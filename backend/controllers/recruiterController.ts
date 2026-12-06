import type { Request, Response, NextFunction } from "express";
import { HttpStatusCode, CustomError } from "../utils/error-handler";
import pool from "../db";
import { recruiterProfileSchema } from "../schemas";
import type { RecruiterProfileRow } from "../types/domain";

const createRecruiterProfile = async (req: Request, res: Response, next: NextFunction) => {
  const user_id = req.user.id;
  try {
    const { company_name, type_of_organization, location } = recruiterProfileSchema.parse(req.body as unknown);
    if (!user_id || !company_name || !type_of_organization || !location) {
      throw new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        "Company Name, type of organization and location are required",
        true
      );
    }

    // One row per user. A second submit returns the row already stored.
    const recruiter = await pool.transaction(async (client) => {
      const inserted = await client.query<RecruiterProfileRow>(
        `INSERT INTO recruiter (user_id, company_name, type_of_organization, location, created_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (user_id) DO NOTHING
         RETURNING id, user_id, company_name, type_of_organization, location, created_at`,
        [user_id, company_name, type_of_organization, location]
      );
      const created = inserted.rows[0];
      if (created) {
        await client.query("UPDATE users SET updated_at = now() WHERE id = $1", [user_id]);
        return created;
      }
      const saved = (await client.query<RecruiterProfileRow>(
        `SELECT id, user_id, company_name, type_of_organization, location, created_at
         FROM recruiter WHERE user_id = $1`,
        [user_id]
      )).rows[0];
      if (!saved) throw new Error("Profile insert returned no row");
      return saved;
    });

    res
      .status(HttpStatusCode.OK)
      .json({ recruiter, message: "Profile created successfully" });
  } catch (error) {
    next(error);
  }
};

export { createRecruiterProfile };
