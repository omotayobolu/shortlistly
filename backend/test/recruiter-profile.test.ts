import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import path from "node:path";
import type { NextFunction, Request, Response } from "express";
import { Client } from "pg";
import type { PoolClient } from "pg";
import { recruiterProfileSchema } from "../schemas";

process.env.DATABASE_URL ??= "postgres://shortlistly:shortlistly@127.0.0.1:5432/shortlistly_profile_dedupe";
process.env.JWT_SECRET ??= "test-secret";
process.env.OPENAI_API_KEY ??= "test-key";

const userId = "22222222-2222-4222-8222-222222222222";
const profileId = "44444444-4444-4444-8444-444444444444";

type MockablePool = {
  query: (...args: unknown[]) => Promise<unknown>;
  transaction: <T>(work: (client: PoolClient) => Promise<T>) => Promise<T>;
};

function jsonResponse() {
  return {
    statusCode: 0,
    body: undefined as { recruiter?: { id: string }; message?: string } | undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: { recruiter?: { id: string }; message?: string }) {
      this.body = body;
      return this;
    },
  };
}

test("recruiter profile fields are bounded", () => {
  const fields = {
    company_name: "Acme",
    type_of_organization: "company",
    location: "Nigeria",
  };
  assert.equal(recruiterProfileSchema.safeParse(fields).success, true);
  assert.equal(recruiterProfileSchema.safeParse({
    ...fields,
    company_name: "x".repeat(201),
  }).success, false);
});

test("creating a recruiter profile is idempotent for the same user", async () => {
  const [{ createRecruiterProfile }, dbModule] = await Promise.all([
    import("../controllers/recruiterController.js"),
    import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const original = { query: pool.query, transaction: pool.transaction };
  const statements: string[] = [];
  const saved = {
    id: profileId,
    user_id: userId,
    company_name: "Acme",
    type_of_organization: "company",
    location: "Nigeria",
    created_at: new Date("2026-01-01T00:00:00Z"),
  };
  let inserts = 0;

  pool.query = async (sql) => {
    const text = String(sql);
    assert.match(text, /FROM users/);
    return { rowCount: 1, rows: [{ id: userId, role: "recruiter" }] };
  };
  pool.transaction = async (work) => work({
    query: async (sql: string) => {
      const text = String(sql);
      statements.push(text);
      if (text.includes("INSERT INTO recruiter")) {
        inserts += 1;
        assert.match(text, /ON CONFLICT \(user_id\) DO NOTHING/);
        if (inserts === 1) return { rows: [saved] };
        return { rows: [] };
      }
      if (text.includes("FROM recruiter")) {
        assert.match(text, /WHERE user_id = \$1/);
        return { rows: [saved] };
      }
      assert.match(text, /UPDATE users SET hasprofile = true/);
      return { rowCount: 1, rows: [] };
    },
  } as PoolClient);

  try {
    const body = {
      company_name: "Acme",
      type_of_organization: "company",
      location: "Nigeria",
    };
    const responses = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const res = jsonResponse();
      let received: unknown;
      await createRecruiterProfile(
        { user: { id: userId, role: "recruiter" }, body } as unknown as Request,
        res as unknown as Response,
        ((error: unknown) => { received = error; }) as NextFunction,
      );
      assert.equal(received, undefined);
      assert.equal(res.statusCode, 200);
      responses.push(res.body?.recruiter?.id);
    }
    assert.deepEqual(responses, [profileId, profileId]);
    assert.equal(statements.filter((sql) => sql.includes("UPDATE users SET hasprofile")).length, 2);
    assert.equal(statements.filter((sql) => sql.includes("INSERT INTO recruiter")).length, 2);
  } finally {
    pool.query = original.query;
    pool.transaction = original.transaction;
  }
});

test("a job seeker cannot create a recruiter profile", async () => {
  const [{ createRecruiterProfile }, dbModule] = await Promise.all([
    import("../controllers/recruiterController.js"),
    import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const original = { query: pool.query, transaction: pool.transaction };
  let wrote = false;
  pool.query = async () => ({ rowCount: 1, rows: [{ id: userId, role: "job_seeker" }] });
  pool.transaction = async () => {
    wrote = true;
    throw new Error("should not write");
  };
  try {
    let received: unknown;
    await createRecruiterProfile(
      {
        user: { id: userId, role: "job_seeker" },
        body: { company_name: "Acme", type_of_organization: "company", location: "Nigeria" },
      } as unknown as Request,
      jsonResponse() as unknown as Response,
      ((error: unknown) => { received = error; }) as NextFunction,
    );
    assert.equal(wrote, false);
    assert.ok(received instanceof Error);
    assert.equal((received as unknown as { httpCode: number }).httpCode, 403);
  } finally {
    pool.query = original.query;
    pool.transaction = original.transaction;
  }
});

const databaseUrl = "postgres://shortlistly:shortlistly@127.0.0.1:5432/shortlistly_profile_dedupe";
const adminUrl = "postgres://shortlistly:shortlistly@127.0.0.1:5432/postgres";
const keptId = "55555555-5555-4555-8555-555555555551";
const extraId = "55555555-5555-4555-8555-555555555552";
const oldestId = "55555555-5555-4555-8555-555555555553";
const newerId = "55555555-5555-4555-8555-555555555554";
const referencedUserId = "66666666-6666-4666-8666-666666666661";
const plainUserId = "66666666-6666-4666-8666-666666666662";

test("setup.sql dedupes recruiter profiles and can run twice", async () => {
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
    await client.query("ALTER TABLE public.recruiter DROP CONSTRAINT IF EXISTS recruiter_user_id_key");
    await client.query("DROP INDEX IF EXISTS public.recruiter_user_id_key");
    await client.query(
      `INSERT INTO users (id, email, full_name, role, password_hash, hasprofile)
       VALUES ($1, 'referenced@example.com', 'Referenced Owner', 'recruiter', 'x', true),
              ($2, 'plain@example.com', 'Plain Owner', 'recruiter', 'x', true)`,
      [referencedUserId, plainUserId],
    );
    await client.query(
      `INSERT INTO recruiter (id, user_id, company_name, type_of_organization, location, created_at)
       VALUES ($1, $3, 'First Co', 'company', 'Nigeria', '2026-01-01'),
              ($2, $3, 'Second Co', 'startup', 'Ghana', '2026-01-02'),
              ($4, $5, 'Oldest Co', 'agency', 'Kenya', '2026-01-01'),
              ($6, $5, 'Newer Co', 'company', 'Kenya', '2026-01-03')`,
      [keptId, extraId, referencedUserId, oldestId, plainUserId, newerId],
    );
    await client.query(
      `CREATE TABLE public.profile_note (
         id uuid PRIMARY KEY,
         recruiter_id uuid NOT NULL REFERENCES public.recruiter(id)
       )`,
    );
    await client.query(
      "INSERT INTO public.profile_note (id, recruiter_id) VALUES ($1, $2)",
      ["77777777-7777-4777-8777-777777777777", keptId],
    );

    await client.query(setup);

    const profiles = await client.query<{ id: string; user_id: string; company_name: string }>(
      `SELECT id, user_id, company_name FROM recruiter ORDER BY company_name`,
    );
    assert.deepEqual(profiles.rows, [
      { id: keptId, user_id: referencedUserId, company_name: "First Co" },
      { id: oldestId, user_id: plainUserId, company_name: "Oldest Co" },
    ]);
    const note = await client.query<{ recruiter_id: string }>(
      "SELECT recruiter_id FROM public.profile_note",
    );
    assert.deepEqual(note.rows, [{ recruiter_id: keptId }]);

    await client.query(
      `INSERT INTO recruiter (user_id, company_name, type_of_organization, location)
       VALUES ($1, 'Again', 'company', 'Nigeria')
       ON CONFLICT (user_id) DO NOTHING`,
      [referencedUserId],
    );
    const stillOne = await client.query(
      "SELECT id FROM recruiter WHERE user_id = $1",
      [referencedUserId],
    );
    assert.equal(stillOne.rowCount, 1);
    assert.equal(stillOne.rows[0].id, keptId);

    await client.query(setup);
    const afterRerun = await client.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM recruiter",
    );
    assert.equal(afterRerun.rows[0]?.count, 2);

    await client.query("DROP INDEX IF EXISTS public.recruiter_user_id_key");
    const secondReferencedId = "55555555-5555-4555-8555-555555555559";
    await client.query(
      `INSERT INTO recruiter (id, user_id, company_name, type_of_organization, location, created_at)
       VALUES ($1, $2, 'Also referenced', 'company', 'Nigeria', '2026-02-01')`,
      [secondReferencedId, referencedUserId],
    );
    await client.query(
      "INSERT INTO public.profile_note (id, recruiter_id) VALUES ($1, $2)",
      ["77777777-7777-4777-8777-777777777778", secondReferencedId],
    );
    await assert.rejects(
      () => client.query(setup),
      /more than one profile row referenced/,
    );
    await client.query("ROLLBACK");
    const preserved = await client.query<{ id: string }>(
      "SELECT id FROM recruiter WHERE user_id = $1 ORDER BY id",
      [referencedUserId],
    );
    assert.deepEqual(preserved.rows.map((row) => row.id), [keptId, secondReferencedId].sort());
  } finally {
    await client.end();
  }
});
