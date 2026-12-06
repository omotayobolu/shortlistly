import type { Request, Response, NextFunction } from "express";
import { HttpStatusCode, CustomError } from "../utils/error-handler";
import pool from "../db";
import { jobEmbeddingQueue } from "../utils/jobEmbeddingQueue";
import { createJobSchema, idParamSchema, jobStatusSchema, recruiterIdParamSchema } from "../schemas";
import type { JobRow } from "../types/domain";

const createJob = async (req: Request, res: Response, next: NextFunction) => {
  const recruiter_id = req.user.id;
  try {
    const { job_details } = createJobSchema.parse(req.body as unknown);
    if (!recruiter_id || !job_details) {
      throw new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        "Recruiter id and job details are required."
      );
    }

    await pool.transaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `INSERT INTO jobs
         (recruiter_id, workspace_id, job_title, job_description, location, required_skills,
          job_status, work_type, embedding_status, created_at)
         VALUES (
           $1,
           (SELECT workspace_id FROM workspace_members
             WHERE user_id = $1
             ORDER BY CASE member_role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
                      created_at
             LIMIT 1),
           $2, $3, $4, $5, $6, $7, 'pending', NOW()) RETURNING id`,
        [recruiter_id, job_details.job_title, job_details.job_description,
          job_details.location, job_details.required_skills, "active", job_details.work_type],
      );
      const saved = result.rows[0];
      if (!saved) throw new Error("Job insert returned no row");
      const queueId = await jobEmbeddingQueue.enqueue(client, saved.id);
      await client.query("UPDATE jobs SET embedding_job_id = $1 WHERE id = $2", [queueId, saved.id]);
    });

    res
      .status(HttpStatusCode.CREATED)
      .json({ message: "Job created successfully." });
  } catch (error) {
    next(error);
  }
};

const getJobsByRecruiter = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { recruiterId } = recruiterIdParamSchema.parse(req.params);
    if (!recruiterId) {
      throw new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        "Recruiter ID is required in params.",
        true
      );
    }

    if (recruiterId !== req.user.id) {
      throw new CustomError(
        "FORBIDDEN",
        HttpStatusCode.FORBIDDEN,
        "You can only view your own jobs.",
        true
      );
    }

    const recruiterCheck = await pool.query<{ id: string }>(
      "SELECT id FROM users WHERE id = $1",
      [recruiterId]
    );

    if (recruiterCheck.rowCount === 0) {
      throw new CustomError(
        "NOT FOUND",
        HttpStatusCode.NOT_FOUND,
        "Recruiter not found.",
        true
      );
    }

    const jobs = await pool.query<Omit<JobRow, "recruiter_id"> & { applicants_count: string; top_match: number | null }>(
      `SELECT 
      jobs.id,
      jobs.job_title,
      jobs.job_description,
      jobs.summary,
      jobs.location,
      jobs.required_skills,
      jobs.created_at,
      jobs.work_type,
      jobs.job_status,
      COUNT(candidates.id) AS applicants_count,
      MAX(screenings.score) FILTER (WHERE candidates.id IS NOT NULL) AS top_match
      FROM jobs
      LEFT JOIN screenings
        ON jobs.id = screenings.job_id
      LEFT JOIN candidates
        ON candidates.id = screenings.candidate_id
        AND candidates.workspace_id IS NOT DISTINCT FROM jobs.workspace_id
      WHERE recruiter_id = $1
        AND (
          jobs.workspace_id IS NULL
          OR EXISTS (
            SELECT 1 FROM workspace_members
            WHERE workspace_members.workspace_id = jobs.workspace_id
              AND workspace_members.user_id = $1
          )
        )
      GROUP BY jobs.id, jobs.job_title, jobs.job_description, jobs.location, jobs.required_skills, jobs.created_at
      ORDER BY created_at DESC`,
      [recruiterId]
    );

    res.status(HttpStatusCode.OK).json({ jobs: jobs.rows });
  } catch (error) {
    next(error);
  }
};

const getJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = idParamSchema.parse(req.params);
    if (!id) {
      throw new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        "Job id is required in params.",
        true
      );
    }

    const job = await pool.query<JobRow>(
      "SELECT id, recruiter_id, job_title, job_description, location, required_skills, job_status, work_type, summary, created_at FROM jobs WHERE id = $1",
      [id]
    );

    if (job.rowCount === 0) {
      throw new CustomError(
        "NOT FOUND",
        HttpStatusCode.NOT_FOUND,
        "Job not found",
        true
      );
    }

    res.status(HttpStatusCode.OK).json({ job: job.rows[0] });
  } catch (error) {
    next(error);
  }
};

const updateJobStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = idParamSchema.parse(req.params);
    const { job_status } = jobStatusSchema.parse(req.body as unknown);
    if (!id || !job_status) {
      return res.status(HttpStatusCode.BAD_REQUEST).json({
        error: "Job ID and status are required to update job status.",
      });
    }

    const recruiter_id = req.user.id;
    const existingJob = await pool.query<{ id: string }>(
      `SELECT id FROM jobs WHERE id = $1 AND recruiter_id = $2
       AND (
         workspace_id IS NULL
         OR EXISTS (
           SELECT 1 FROM workspace_members
           WHERE workspace_members.workspace_id = jobs.workspace_id
             AND workspace_members.user_id = $2
         )
       )`,
      [id, recruiter_id]
    );

    if (existingJob.rowCount === 0) {
      return res.status(HttpStatusCode.NOT_FOUND).json({
        error: "Job not found.",
      });
    }

    const result = await pool.query<JobRow>(
      "UPDATE jobs SET job_status = $1 WHERE id = $2 RETURNING id, recruiter_id, job_title, job_description, location, required_skills, job_status, work_type, summary, created_at",
      [job_status, id]
    );

    res.status(HttpStatusCode.OK).json({
      message: "Job status updated successfully.",
      job: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

const deleteJob = async (req: Request, res: Response, next: NextFunction) => {
  const recruiter_id = req.user.id;
  try {
    const { id } = idParamSchema.parse(req.params);
    if (!id || !recruiter_id) {
      throw new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        "Job Id and recruiter_id are needed to delete a job post",
        true
      );
    }

    const result = await pool.query<{ id: string }>(
      `DELETE FROM jobs WHERE id = $1 AND recruiter_id = $2
       AND (
         workspace_id IS NULL
         OR EXISTS (
           SELECT 1 FROM workspace_members
           WHERE workspace_members.workspace_id = jobs.workspace_id
             AND workspace_members.user_id = $2
         )
       )
       RETURNING id`,
      [id, recruiter_id]
    );

    if (result.rowCount === 0) {
      throw new CustomError(
        "NOT FOUND",
        HttpStatusCode.NOT_FOUND,
        "Job not found",
        true
      );
    }

    res.status(HttpStatusCode.OK).json({ message: "Job deleted successfully" });
  } catch (error) {
    next(error);
  }
};

export { createJob, getJob, deleteJob, getJobsByRecruiter, updateJobStatus };
