import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import pool from "../db";
import { requiredEnv } from "../env";
import { loginSchema, registerSchema } from "../schemas";
import type { User } from "../types/domain";
import { hashPassword, verifyPassword } from "../utils/password";

interface AuthUser extends User {
  password_hash: string | null;
}

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

const publicUser = (user: User): User => ({
  id: user.id,
  email: user.email,
  full_name: user.full_name,
  has_profile: user.has_profile,
});

function setAuthCookie(res: Response, user: User): void {
  const token = jwt.sign(
    { id: user.id, auth_method: "password" },
    requiredEnv("JWT_SECRET"),
    { expiresIn: "7d" }
  );
  res.cookie("token", token, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function workspaceName(fullName: string, companyName: string | undefined): string {
  if (companyName && companyName.trim()) return companyName.trim();
  return `${fullName}'s workspace`;
}

async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = registerSchema.parse(req.body as unknown);
    const email = parsed.email;
    const full_name = parsed.full_name;
    const password = parsed.password;
    const existing = await pool.query<{ id: string }>(
      "SELECT id FROM users WHERE lower(email) = $1 LIMIT 1",
      [email]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const passwordHash = await hashPassword(password);
    const saved = await pool.transaction(async (client) => {
      const result = await client.query<User>(
        `INSERT INTO users (email, full_name, password_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT ((lower(email))) DO NOTHING
         RETURNING id, email, full_name, false AS has_profile`,
        [email, full_name, passwordHash]
      );
      const created = result.rows[0];
      if (!created) return null;

      const workspace = await client.query<{ id: string }>(
        "INSERT INTO workspaces (name) VALUES ($1) RETURNING id",
        [workspaceName(full_name, parsed.company_name)]
      );
      const workspaceId = workspace.rows[0]?.id;
      if (!workspaceId) throw new Error("Workspace insert returned no row");
      await client.query(
        `INSERT INTO workspace_members (workspace_id, user_id, member_role)
         VALUES ($1, $2, 'owner')`,
        [workspaceId, created.id]
      );
      return created;
    });
    if (!saved) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    const user = publicUser(saved);
    setAuthCookie(res, user);
    return res.status(201).json({ message: "Account created", user });
  } catch (error) {
    next(error);
  }
}

async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = loginSchema.parse(req.body as unknown);
    const result = await pool.query<AuthUser>(
      `SELECT u.id, u.email, u.full_name, u.password_hash,
              EXISTS (SELECT 1 FROM recruiter r WHERE r.user_id = u.id) AS has_profile
       FROM users u WHERE lower(u.email) = $1 LIMIT 1`,
      [email]
    );
    const user = result.rows[0];
    const matches = await verifyPassword(password, user?.password_hash);
    if (!user || !matches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    await pool.query("UPDATE users SET last_login_at = now() WHERE id = $1", [user.id]);
    const safeUser = publicUser(user);
    setAuthCookie(res, safeUser);
    return res.status(200).json({ message: "Logged in", user: safeUser });
  } catch (error) {
    next(error);
  }
}

function logout(_req: Request, res: Response) {
  res.clearCookie("token", cookieOptions);
  res.status(200).json({ message: "Logged out" });
}

function getCurrentUser(req: Request, res: Response) {
  res.status(200).json({ message: "Authenticated", user: publicUser(req.user) });
}

export { register, login, logout, getCurrentUser };
