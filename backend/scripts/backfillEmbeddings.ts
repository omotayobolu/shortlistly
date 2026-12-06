import "dotenv/config";
import pool from "../db";
import { embedJob } from "../utils/embed";
import { vectorLiteral } from "../utils/vector";
import type { JobDetails } from "../types/domain";

type JobToBackfill = JobDetails & { id: string };

async function backfillJobs(): Promise<number> {
  let failures = 0;
  const jobs = await pool.query<JobToBackfill>(
    `SELECT id, job_title, job_description, location, required_skills,
            work_type, job_status
     FROM jobs WHERE embedding IS NULL`
  );
  for (const job of jobs.rows) {
    try {
      const embedding = vectorLiteral(await embedJob(job));
      await pool.query("UPDATE jobs SET embedding = $1::vector WHERE id = $2", [
        embedding,
        job.id,
      ]);
      console.log(`Backfilled job ${job.id}`);
    } catch (error) {
      failures += 1;
      console.error(`Could not backfill job ${job.id}:`, error);
    }
  }
  return failures;
}

async function main(): Promise<void> {
  try {
    const failures = await backfillJobs();
    if (failures > 0) {
      console.error(`${failures} embeddings could not be backfilled`);
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Embedding backfill failed:", error);
  process.exitCode = 1;
});
