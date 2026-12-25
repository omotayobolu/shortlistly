import assert from "node:assert/strict";
import test from "node:test";
import type { PoolClient } from "pg";

process.env.DATABASE_URL = "postgres://test:test@localhost:5432/test";
process.env.AWS_REGION = "us-east-1";
process.env.OPENAI_API_KEY = "test-key";

type MockablePool = {
  query: (...args: unknown[]) => Promise<unknown>;
  transaction: <T>(work: (client: PoolClient) => Promise<T>) => Promise<T>;
};

test("ensureJobMustHaveChecklist reuses a persisted list including empty", async () => {
  const [{ ensureJobMustHaveChecklist }, dbModule] = await Promise.all([
    import("../utils/screeningQueue.js"),
    import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  const originalFetch = global.fetch;
  try {
    pool.query = async () => { assert.fail("Extracted checklists must not hit the database"); };
    global.fetch = async () => { assert.fail("Extracted checklists must not call OpenAI"); };
    const locked = await ensureJobMustHaveChecklist("job-id", "CTO role", [{
      requirement: "10+ years leadership",
      short_label: "10+ years leadership",
      is_core: true,
    }]);
    assert.equal(locked.length, 1);
    assert.deepEqual(await ensureJobMustHaveChecklist("job-id", "CTO role", []), []);
  } finally {
    pool.query = originalQuery;
    global.fetch = originalFetch;
  }
});

test("ensureJobMustHaveChecklist lazily extracts and persists when the job checklist is null", async () => {
  const [{ ensureJobMustHaveChecklist }, dbModule] = await Promise.all([
    import("../utils/screeningQueue.js"),
    import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  const originalFetch = global.fetch;
  const checklist = [{
    requirement: "10+ years in technology leadership",
    short_label: "10+ years tech leadership",
    is_core: true,
  }, {
    requirement: "Python / Django",
    short_label: "Python / Django",
    is_core: true,
  }, {
    requirement: "SOC 2 / ISO 27001",
    short_label: "SOC 2 / ISO 27001",
    is_core: true,
  }];
  let persisted: unknown = null;
  let fetchCalls = 0;
  try {
    pool.query = async (sql, params) => {
      const text = String(sql);
      const values = (params ?? []) as unknown[];
      if (text.includes("SET must_have_checklist")) {
        assert.match(text, /must_have_checklist IS NULL/);
        assert.deepEqual(values[1], "job-id");
        persisted = JSON.parse(String(values[0]));
        assert.equal((persisted as unknown[]).filter((item) => (item as { is_core?: boolean }).is_core).length, 2);
        return { rows: [{ must_have_checklist: persisted }] };
      }
      assert.fail(text);
    };
    global.fetch = async (url, options) => {
      fetchCalls += 1;
      assert.equal(String(url), "https://api.openai.com/v1/responses");
      const body = JSON.parse(String(options?.body));
      assert.equal(body.text.format.name, "job_must_have_checklist");
      assert.match(JSON.stringify(body), /CTO role/);
      return new Response(JSON.stringify({
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ must_haves: checklist }) }] }],
      }), { status: 200 });
    };
    const locked = await ensureJobMustHaveChecklist("job-id", "CTO role", null);
    assert.equal(fetchCalls, 1);
    assert.equal(locked.length, 3);
    assert.equal(locked.filter((item) => item.is_core).length, 2);
    assert.ok(Array.isArray(persisted));
  } finally {
    pool.query = originalQuery;
    global.fetch = originalFetch;
  }
});

test("ensureJobMustHaveChecklist uses a raced write instead of overwriting it", async () => {
  const [{ ensureJobMustHaveChecklist }, dbModule] = await Promise.all([
    import("../utils/screeningQueue.js"),
    import("../db.js"),
  ]);
  const pool = dbModule.default as unknown as MockablePool;
  const originalQuery = pool.query;
  const originalFetch = global.fetch;
  const winner = [{
    requirement: "Winner checklist",
    short_label: "Winner",
    is_core: true,
  }];
  try {
    pool.query = async (sql) => {
      const text = String(sql);
      if (text.includes("SET must_have_checklist")) return { rows: [] };
      if (text.includes("SELECT must_have_checklist")) {
        return { rows: [{ must_have_checklist: winner }] };
      }
      assert.fail(text);
    };
    global.fetch = async () => new Response(JSON.stringify({
      status: "completed",
      output: [{ type: "message", content: [{
        type: "output_text",
        text: JSON.stringify({ must_haves: [{ requirement: "Loser", short_label: "Loser", is_core: false }] }),
      }] }],
    }), { status: 200 });
    const locked = await ensureJobMustHaveChecklist("job-id", "CTO role", null);
    assert.deepEqual(locked, winner);
  } finally {
    pool.query = originalQuery;
    global.fetch = originalFetch;
  }
});
