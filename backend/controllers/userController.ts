import type { Request, Response, NextFunction } from "express";
import { HttpStatusCode, CustomError } from "../utils/error-handler";
import pool from "../db";
import type { User } from "../types/domain";

const getUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    if (!userId) {
      throw new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        "User ID is required",
        true
      );
    }

    const user = await pool.query<User & { created_at: Date }>(
      `SELECT u.id, u.email, u.full_name, u.created_at,
              EXISTS (SELECT 1 FROM recruiter r WHERE r.user_id = u.id) AS has_profile
       FROM users u WHERE u.id = $1`,
      [userId],
    );
    if (user.rows.length === 0) {
      throw new CustomError(
        "NOT FOUND",
        HttpStatusCode.NOT_FOUND,
        "User not found",
        true
      );
    }
    res.status(HttpStatusCode.OK).json({
      message: "User retrieved successfully",
      user: user.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

export { getUser };
