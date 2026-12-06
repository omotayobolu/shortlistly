import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Client } from "pg";

const databaseUrl = "postgres://shortlistly:shortlistly@127.0.0.1:5432/shortlistly_profile_dedupe";
const adminUrl = "postgres://shortlistly:shortlistly@127.0.0.1:5432/postgres";

test("setup.sql drops the recruiter table and can run twice", async () => {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'shortlistly_profile_dedupe' AND pid <> pg_backend_pid()",
    );
    await admin.query("DROP DATABASE IF EXISTS shortlistly_profile_dedupe");
    await admin.query("CREATE DATABASE shortlistly_profile_dedupe");
  } finally {
    await admin.end();
  }

  const setup = readFileSync(path.join(process.cwd(), "models", "setup.sql"), "utf8");
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(setup);
    const fresh = await client.query<{ present: string | null }>(
      "SELECT to_regclass('public.recruiter')::text AS present",
    );
    assert.equal(fresh.rows[0]?.present ?? null, null);

    const userId = "66666666-6666-4666-8666-666666666661";
    const jobId = "77777777-7777-4777-8777-777777777771";
    await client.query(
      `INSERT INTO users (id, email, full_name, password_hash)
       VALUES ($1, 'owner@example.com', 'Owner', 'x')`,
      [userId],
    );
    await client.query(
      `INSERT INTO jobs (id, recruiter_id, job_title, job_description, required_skills, job_status, created_at)
       VALUES ($1, $2, 'Engineer', 'Build the product', ARRAY['TypeScript'], 'active', NOW())`,
      [jobId, userId],
    );
    await client.query(`
      CREATE TABLE public.recruiter (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
        type_of_organization varchar,
        location varchar,
        created_at timestamp without time zone DEFAULT now(),
        company_name text
      );
    `);
    await client.query(
      `INSERT INTO public.recruiter (user_id, company_name, type_of_organization, location)
       VALUES ($1, 'Old Co', 'agency', 'Lagos')`,
      [userId],
    );
    await client.query(`
      CREATE TABLE public.profile_note (
        id uuid PRIMARY KEY,
        recruiter_id uuid NOT NULL REFERENCES public.recruiter(id)
      );
    `);

    await client.query(setup);
    await client.query(setup);

    const dropped = await client.query<{ present: string | null }>(
      `SELECT to_regclass('public.recruiter')::text AS present`,
    );
    assert.equal(dropped.rows[0]?.present ?? null, null);
    const index = await client.query<{ present: string | null }>(
      "SELECT to_regclass('public.recruiter_user_id_key')::text AS present",
    );
    assert.equal(index.rows[0]?.present ?? null, null);

    const job = await client.query<{ id: string; recruiter_id: string }>(
      "SELECT id, recruiter_id FROM jobs WHERE id = $1",
      [jobId],
    );
    assert.deepEqual(job.rows, [{ id: jobId, recruiter_id: userId }]);

    const target = await client.query<{ rel: string }>(
      `SELECT c.relname AS rel
       FROM pg_constraint con
       JOIN pg_class src ON src.oid = con.conrelid
       JOIN pg_class c ON c.oid = con.confrelid
       JOIN pg_attribute a ON a.attrelid = src.oid AND a.attnum = con.conkey[1]
       WHERE src.relname = 'jobs'
         AND a.attname = 'recruiter_id'
         AND con.contype = 'f'`,
    );
    assert.deepEqual(target.rows, [{ rel: "users" }]);

    const note = await client.query<{ present: string | null }>(
      "SELECT to_regclass('public.profile_note')::text AS present",
    );
    assert.ok(note.rows[0]?.present);
    const noteFk = await client.query(
      `SELECT 1
       FROM pg_constraint con
       JOIN pg_class src ON src.oid = con.conrelid
       WHERE src.relname = 'profile_note' AND con.contype = 'f'`,
    );
    assert.equal(noteFk.rowCount, 0);
  } finally {
    await client.end();
  }
});
