import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response, NextFunction } from "express";
import type { PoolClient } from "pg";

type MockablePool = {
  query: (...args: unknown[]) => Promise<unknown>;
  transaction: <T>(work: (client: PoolClient) => Promise<T>) => Promise<T>;
};

const details = {
  job_title: "Engineer", job_description: "Build backend services",
  location: "Lagos", required_skills: ["TypeScript"], work_type: "remote",
};

test("job creation inserts and enqueues on the same transaction client before returning 201", async () => {
  process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
  const [{ createJob }, dbModule, { jobEmbeddingQueue }] = await Promise.all([
    import("../controllers/jobsController.js"), import("../db.js"), import("../utils/jobEmbeddingQueue.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  const originalTransaction = pool.transaction;
  const originalEnqueue = jobEmbeddingQueue.enqueue;
  const originalFetch = global.fetch;
  try {
    for (const fail of [false, true]) {
      const events: string[] = [];
      const failure = new Error("Queue insert failed");
      let received: unknown;
      pool.query = async () => { assert.fail("No queries outside the transaction"); };
      global.fetch = async () => { assert.fail("No AI calls in the request"); };
      const client = {
        query: async (sql: string, params: unknown[]) => {
          if (sql.startsWith("INSERT INTO jobs")) {
            assert.match(sql, /embedding_status/);
            assert.match(sql, /'pending'/);
            assert.deepEqual(params, ["recruiter-id", details.job_title, details.job_description,
              details.location, details.required_skills, "active", details.work_type]);
            events.push("insert");
            return { rows: [{ id: "job-id" }] };
          }
          assert.equal(sql, "UPDATE jobs SET embedding_job_id = $1 WHERE id = $2");
          assert.deepEqual(params, ["queue-id", "job-id"]);
          events.push("save-queue-id");
          return { rows: [] };
        },
      } as unknown as PoolClient;
      pool.transaction = async (work) => {
        events.push("begin");
        try {
          const result = await work(client);
          events.push("commit");
          return result;
        } catch (error) {
          events.push("rollback");
          throw error;
        }
      };
      jobEmbeddingQueue.enqueue = async (actualClient, id) => {
        assert.equal(actualClient, client);
        assert.equal(id, "job-id");
        events.push("enqueue");
        if (fail) throw failure;
        return "queue-id";
      };
      const response = {
        status(code: number) { assert.equal(code, 201); return this; },
        json(body: unknown) { assert.deepEqual(body, { message: "Job created successfully." }); events.push("response"); return this; },
      } as Response;
      await createJob(
        { user: { id: "recruiter-id" }, body: { job_details: details } } as unknown as Request,
        response, ((error: unknown) => { received = error; }) as NextFunction,
      );
      assert.equal(received, fail ? failure : undefined);
      assert.deepEqual(events, fail ? ["begin", "insert", "enqueue", "rollback"]
        : ["begin", "insert", "enqueue", "save-queue-id", "commit", "response"]);
    }
  } finally {
    pool.query = originalQuery;
    pool.transaction = originalTransaction;
    jobEmbeddingQueue.enqueue = originalEnqueue;
    global.fetch = originalFetch;
  }
});

test("job embedding reruns reuse the saved vector without calling AI again", async () => {
  process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
  const [{ processJobEmbedding }, dbModule] = await Promise.all([
    import("../utils/jobEmbeddingQueue.js"), import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  const originalTransaction = pool.transaction;
  const originalFetch = global.fetch;
  const originalOpenAIKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-key";
  let hasEmbedding = false;
  let storedChecklist: unknown = null;
  let aiCalls = 0;
  let completions = 0;
  const vector = Array.from({ length: 768 }, (_, index) => index === 0 ? 1 : 0);
  const checklist = [{
    requirement: "Node.js and TypeScript experience",
    short_label: "Node.js / TypeScript",
    is_core: true,
  }];
  try {
    pool.query = async (sql, params) => {
      const text = String(sql);
      if (text.includes("embedding_status = 'processing'")) {
        assert.deepEqual(params, ["job-id"]);
        return { rows: [] };
      }
      assert.equal(text, "UPDATE jobs SET embedding_status = 'completed' WHERE id = $1");
      assert.deepEqual(params, ["job-id"]);
      completions++;
      return { rows: [] };
    };
    const client = {
      query: async (sql: string, params: unknown[]) => {
        if (sql.startsWith("SELECT")) {
          assert.match(sql, /FROM jobs WHERE id = \$1 FOR UPDATE/);
          assert.match(sql, /must_have_checklist/);
          assert.deepEqual(params, ["job-id"]);
          return { rows: [{
            ...details,
            id: "job-id",
            job_status: "active",
            has_embedding: hasEmbedding,
            must_have_checklist: storedChecklist,
          }] };
        }
        if (sql.includes("SET embedding =")) {
          assert.match(sql, /summary = \$2, location = \$3, required_skills = \$4, work_type = \$5/);
          assert.match(sql, /must_have_checklist = \$6::jsonb/);
          assert.deepEqual(params, [
            `[${vector.join(",")}]`,
            "Build useful services",
            "Lagos",
            ["Node.js", "TypeScript"],
            "hybrid",
            JSON.stringify(checklist),
            "job-id",
          ]);
          hasEmbedding = true;
          storedChecklist = checklist;
          return { rows: [], rowCount: 1 };
        }
        assert.fail(sql);
      },
    } as unknown as PoolClient;
    pool.transaction = async (work) => work(client);
    global.fetch = async (url, options) => {
      aiCalls++;
      if (String(url) === "https://api.openai.com/v1/chat/completions") {
        assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer test-key");
        const body = JSON.parse(String(options?.body));
        assert.equal(body.model, "gpt-5.6-terra");
        assert.equal(body.reasoning_effort, "none");
        assert.match(body.messages[0].content, /Build backend services/);
        assert.match(body.messages[0].content, /Required skills/);
        assert.match(body.messages[0].content, /Work type/);
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
          responsibilities: ["Build services"],
          summary: "Build useful services",
          required_skills: ["Node.js", "TypeScript"],
          location: "Lagos",
          work_type: "Hybrid",
        }) } }] }), { status: 200 });
      }
      if (String(url) === "https://api.openai.com/v1/embeddings") {
        const embeddingBody = JSON.parse(String(options?.body));
        assert.match(embeddingBody.input, /Required Skills: Node\.js, TypeScript/);
        assert.match(embeddingBody.input, /Location: Lagos/);
        assert.match(embeddingBody.input, /Work Type: hybrid/);
        return new Response(JSON.stringify({ data: [{ embedding: vector }] }), { status: 200 });
      }
      assert.equal(String(url), "https://api.openai.com/v1/responses");
      const checklistBody = JSON.parse(String(options?.body));
      assert.equal(checklistBody.text.format.name, "job_must_have_checklist");
      assert.match(JSON.stringify(checklistBody), /Build backend services/);
      return new Response(JSON.stringify({
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ must_haves: checklist }) }] }],
      }), { status: 200 });
    };
    await processJobEmbedding({ data: { jobId: "job-id" }, retryCount: 0 });
    assert.equal(aiCalls, 3);
    global.fetch = async () => { assert.fail("Reruns must not call AI"); };
    await processJobEmbedding({ data: { jobId: "job-id" }, retryCount: 1 });
    assert.equal(aiCalls, 3);
    assert.equal(completions, 2);
  } finally {
    pool.query = originalQuery;
    pool.transaction = originalTransaction;
    global.fetch = originalFetch;
    if (originalOpenAIKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalOpenAIKey;
  }
});

test("a rejected role model is logged with the job id and the OpenAI error", async () => {
  process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
  const [{ processJobEmbedding }, dbModule, { logger }] = await Promise.all([
    import("../utils/jobEmbeddingQueue.js"), import("../db.js"), import("../utils/logger.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  const originalTransaction = pool.transaction;
  const originalFetch = global.fetch;
  const originalLog = logger.error;
  const originalKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-key";
  const lines: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  logger.error = (message, meta) => { lines.push({ message, meta }); };
  try {
    pool.query = async (sql, params) => {
      const text = String(sql);
      if (text.includes("embedding_status = 'processing'")) return { rows: [] };
      assert.deepEqual(params, ["failed", "job-id"]);
      return { rows: [] };
    };
    pool.transaction = async (work) => work({
      query: async (sql: string) => {
        assert.match(sql, /FOR UPDATE/);
        return { rows: [{
          id: "job-id", job_title: "Engineer", job_description: "Build backend services",
          location: "Lagos", required_skills: ["TypeScript"], work_type: "remote",
          job_status: "active", has_embedding: false, must_have_checklist: null,
        }] };
      },
    } as unknown as PoolClient);
    global.fetch = async () => new Response(JSON.stringify({
      error: { message: "The model 'gpt-6' does not exist" },
    }), { status: 404 });
    await assert.rejects(
      processJobEmbedding({ data: { jobId: "job-id" }, retryCount: 2 }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, "Job description parsing failed");
        assert.match(String((error.cause as Error).message), /OpenAI request failed \(404\): The model 'gpt-6' does not exist/);
        return true;
      },
    );
    assert.equal(lines[0]?.message, "job embedding failed");
    assert.equal(lines[0]?.meta?.jobId, "job-id");
    assert.match(String(lines[0]?.meta?.error), /does not exist/);
    assert.match(String(lines[0]?.meta?.stack), /Job description parsing failed/);
  } finally {
    pool.query = originalQuery;
    pool.transaction = originalTransaction;
    global.fetch = originalFetch;
    logger.error = originalLog;
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
  }
});

test("startup requeues role embeddings whose queue job is not live", async () => {
  process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
  const [{ requeueIncompleteEmbeddings, jobEmbeddingQueue }, dbModule] = await Promise.all([
    import("../utils/jobEmbeddingQueue.js"), import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  const originalTransaction = pool.transaction;
  const originalEnqueue = jobEmbeddingQueue.enqueue;
  const events: string[] = [];
  try {
    pool.query = async (sql) => {
      const text = String(sql);
      assert.match(text, /embedding IS NULL/);
      assert.match(text, /'failed'/);
      assert.match(text, /pgboss\.job/);
      assert.match(text, /'created', 'retry', 'active'/);
      return { rows: [{ id: "dead-job" }, { id: "live-job" }] };
    };
    pool.transaction = async (work) => work({
      query: async (sql: string, params: unknown[]) => {
        if (sql.includes("FOR UPDATE")) {
          assert.match(sql, /SKIP LOCKED/);
          return { rows: params[0] === "live-job" ? [] : [{ id: params[0] }] };
        }
        assert.equal(sql, "UPDATE jobs SET embedding_job_id = $1, embedding_status = 'pending' WHERE id = $2");
        assert.deepEqual(params, ["queue-id", "dead-job"]);
        events.push("update");
        return { rows: [] };
      },
    } as unknown as PoolClient);
    jobEmbeddingQueue.enqueue = async (client, jobId) => {
      assert.equal(jobId, "dead-job");
      assert.equal(typeof (client as { query?: unknown }).query, "function");
      events.push("enqueue");
      return "queue-id";
    };
    assert.equal(await requeueIncompleteEmbeddings(), 1);
    assert.deepEqual(events, ["enqueue", "update"]);
  } finally {
    pool.query = originalQuery;
    pool.transaction = originalTransaction;
    jobEmbeddingQueue.enqueue = originalEnqueue;
  }
});
