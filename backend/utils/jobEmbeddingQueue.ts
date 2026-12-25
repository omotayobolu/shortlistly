import type { PoolClient } from "pg";
import type { PgBoss, Db } from "pg-boss" with { "resolution-mode": "import" };
import pool from "../db";
import type { JobDetails } from "../types/domain";
import {
  extractJobMustHaveChecklist,
  hasExtractedJobMustHaveChecklist,
  readStoredJobMustHaveChecklist,
} from "./jobMustHaveChecklist";
import { parseJobDescription } from "./parseResume";
import { embedJob } from "./embed";
import { vectorLiteral } from "./vector";
import { describeError } from "./error-handler";
import { logger } from "./logger";
import { getQueueBoss, queuePolicy, startQueueBoss, stopQueueBoss } from "./queueBoss";

const QUEUE = "job-embedding";

// jobs.work_type is varchar(10). Only the three workplace values fit that column.
function workplace(value: string): "onsite" | "hybrid" | "remote" | null {
  const text = value.trim().toLowerCase().replace(/[\s-]+/g, "");
  if (text === "onsite" || text === "hybrid" || text === "remote") return text;
  return null;
}
type EmbeddingJob = { jobId: string };
type JobToEmbed = JobDetails & {
  id: string;
  has_embedding: boolean;
  must_have_checklist: unknown;
};

function roleText(row: Pick<JobDetails, "job_title" | "job_description">): string {
  return [row.job_title, row.job_description].filter((part) => part && part.trim()).join("\n");
}

function getBoss(): PgBoss {
  try {
    return getQueueBoss();
  } catch {
    throw new Error("Job embedding queue is not ready");
  }
}

async function enqueue(client: PoolClient, jobId: string): Promise<string> {
  const db: Db = { executeSql: (text, values) => client.query(text, values) };
  const id = await getBoss().send(QUEUE, { jobId }, { db });
  if (!id) throw new Error("Could not enqueue job embedding");
  return id;
}

export async function processJobEmbedding(job: { data: EmbeddingJob; retryCount: number }): Promise<void> {
  const { jobId } = job.data;
  logger.info("job embedding started", { jobId, retryCount: job.retryCount });
  try {
    await pool.query("UPDATE jobs SET embedding_status = 'processing' WHERE id = $1", [jobId]);
    const exists = await pool.transaction(async (client) => {
      // Serialize duplicate deliveries for this job, including the AI work.
      const result = await client.query<JobToEmbed>(
        `SELECT id, job_title, job_description, location, required_skills, work_type,
                job_status, embedding IS NOT NULL AS has_embedding, must_have_checklist
         FROM jobs WHERE id = $1 FOR UPDATE`, [jobId],
      );
      const row = result.rows[0];
      if (!row) return false;
      if (!row.has_embedding) {
        const parsed = await parseJobDescription(row.job_description);
        const location = parsed.location || row.location || null;
        const requiredSkills = parsed.required_skills.length > 0
          ? parsed.required_skills
          : (row.required_skills ?? []);
        const workType = workplace(parsed.work_type) ?? row.work_type ?? null;
        const embedding = vectorLiteral(await embedJob({
          ...row,
          location: location ?? "",
          required_skills: requiredSkills,
          work_type: workType ?? "",
          responsibilities: parsed.responsibilities,
        }));
        // Prefer a checklist already locked on the job (including []); otherwise extract once.
        const checklist = hasExtractedJobMustHaveChecklist(row.must_have_checklist)
          ? readStoredJobMustHaveChecklist(row.must_have_checklist)
          : await extractJobMustHaveChecklist(roleText(row));
        await client.query(
          `UPDATE jobs
           SET embedding = $1::vector, summary = $2, location = $3, required_skills = $4, work_type = $5,
               must_have_checklist = $6::jsonb
           WHERE id = $7`,
          [embedding, parsed.summary, location, requiredSkills, workType, JSON.stringify(checklist), jobId],
        );
      }
      return true;
    });
    if (!exists) {
      logger.info("job embedding skipped", { jobId, reason: "job missing" });
      return;
    }

    await pool.query("UPDATE jobs SET embedding_status = 'completed' WHERE id = $1", [jobId]);
    logger.info("job embedding completed", { jobId });
  } catch (error) {
    const described = describeError(error);
    logger.error("job embedding failed", { jobId, error: described.message, stack: described.stack });
    await pool.query("UPDATE jobs SET embedding_status = $1 WHERE id = $2", [
      job.retryCount >= queuePolicy.retryLimit ? "failed" : "pending", jobId,
    ]);
    throw error;
  }
}

// Jobs whose queue row already failed (or never landed) are sent again.
// A created, retry, or active pg-boss job is left alone.
const INCOMPLETE_EMBEDDINGS = `
  SELECT j.id
  FROM jobs j
  WHERE j.embedding IS NULL
    AND j.embedding_status IN ('pending', 'processing', 'failed')
    AND NOT EXISTS (
      SELECT 1 FROM pgboss.job q
      WHERE q.name = 'job-embedding'
        AND q.id = j.embedding_job_id
        AND q.state IN ('created', 'retry', 'active')
    )
  ORDER BY j.created_at NULLS LAST, j.id
  LIMIT 100`;

export async function requeueIncompleteEmbeddings(): Promise<number> {
  let requeued = 0;
  for (;;) {
    const pending = await pool.query<{ id: string }>(INCOMPLETE_EMBEDDINGS);
    if (pending.rows.length === 0) return requeued;
    let sentThisPage = 0;
    for (const candidate of pending.rows) {
      const sent = await pool.transaction(async (client) => {
        const locked = await client.query<{ id: string }>(
          `SELECT j.id
           FROM jobs j
           WHERE j.id = $1
             AND j.embedding IS NULL
             AND j.embedding_status IN ('pending', 'processing', 'failed')
             AND NOT EXISTS (
               SELECT 1 FROM pgboss.job q
               WHERE q.name = 'job-embedding'
                 AND q.id = j.embedding_job_id
                 AND q.state IN ('created', 'retry', 'active')
             )
           FOR UPDATE OF j SKIP LOCKED`,
          [candidate.id],
        );
        const row = locked.rows[0];
        if (!row) return false;
        const queueJobId = await jobEmbeddingQueue.enqueue(client, row.id);
        await client.query(
          "UPDATE jobs SET embedding_job_id = $1, embedding_status = 'pending' WHERE id = $2",
          [queueJobId, row.id],
        );
        logger.info("requeued job embedding", { jobId: row.id, queueJobId });
        return true;
      });
      if (sent) {
        requeued += 1;
        sentThisPage += 1;
      }
    }
    if (pending.rows.length < 100 || sentThisPage === 0) return requeued;
  }
}

async function start(): Promise<void> {
  const instance = await startQueueBoss();
  await instance.createQueue(QUEUE, queuePolicy);
  const requeued = await requeueIncompleteEmbeddings();
  await instance.work<EmbeddingJob>(QUEUE, async ([job]) => {
    if (job) await processJobEmbedding(job);
  });
  logger.info("worker started", { queue: QUEUE, requeued });
}

async function stop(): Promise<void> {
  await stopQueueBoss();
}

export const jobEmbeddingQueue = { enqueue, start, stop };
