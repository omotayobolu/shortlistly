import assert from "node:assert/strict";
import { test } from "node:test";
import type { NextFunction, Request, Response } from "express";

type MockablePool = {
  query: (...args: unknown[]) => Promise<unknown>;
};

const jobId = "11111111-1111-4111-8111-111111111111";
const ownerId = "22222222-2222-4222-8222-222222222222";
const otherId = "33333333-3333-4333-8333-333333333333";

function jsonResponse() {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  return res;
}

test("getJobsByRecruiter rejects another recruiter's id before querying", async () => {
  process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
  const [{ getJobsByRecruiter }, dbModule] = await Promise.all([
    import("../controllers/jobsController.js"),
    import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  let queries = 0;
  pool.query = async () => {
    queries += 1;
    return { rowCount: 1, rows: [] };
  };
  let received: unknown;
  try {
    await getJobsByRecruiter(
      { user: { id: ownerId, role: "recruiter" }, params: { recruiterId: otherId } } as unknown as Request,
      jsonResponse() as unknown as Response,
      ((error: unknown) => { received = error; }) as NextFunction,
    );
    assert.equal(queries, 0);
    assert.ok(received instanceof Error);
    assert.equal(received.message, "You can only view your own jobs.");
    assert.equal((received as unknown as { httpCode: number }).httpCode, 403);
  } finally {
    pool.query = originalQuery;
  }
});

test("getJobsByRecruiter lists jobs only for the logged-in recruiter", async () => {
  process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
  const [{ getJobsByRecruiter }, dbModule] = await Promise.all([
    import("../controllers/jobsController.js"),
    import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  const jobs = [{ id: jobId, job_title: "Engineer" }];
  pool.query = async (sql, params) => {
    const text = String(sql);
    if (text.includes("FROM users")) {
      assert.deepEqual(params, [ownerId]);
      return { rowCount: 1, rows: [{ id: ownerId, role: "recruiter" }] };
    }
    assert.match(text, /WHERE recruiter_id = \$1/);
    assert.deepEqual(params, [ownerId]);
    return { rowCount: 1, rows: jobs };
  };
  const res = jsonResponse();
  try {
    await getJobsByRecruiter(
      { user: { id: ownerId, role: "recruiter" }, params: { recruiterId: ownerId } } as unknown as Request,
      res as unknown as Response,
      (() => assert.fail("Unexpected error")) as NextFunction,
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { jobs });
  } finally {
    pool.query = originalQuery;
  }
});
