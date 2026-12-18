import assert from "node:assert/strict";
import test from "node:test";
import { parseJobDescription } from "../utils/parseResume";

test("job description parsing keeps responsibilities, skills, location, and work type", async () => {
  const originalFetch = global.fetch;
  const originalKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-key";
  global.fetch = async (url, options) => {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, "gpt-5.6-terra");
    assert.match(body.messages[0].content, /Required skills/);
    assert.match(body.messages[0].content, /Location/);
    assert.match(body.messages[0].content, /Work type/);
    assert.match(body.messages[0].content, /Node\.js and TypeScript in Lagos, hybrid/);
    return new Response(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({
            responsibilities: [" Design APIs "],
            summary: " Backend role. ",
            required_skills: [" Node.js ", "TypeScript", " "],
            location: " Lagos ",
            work_type: " hybrid ",
          }),
        },
      }],
    }), { status: 200 });
  };
  try {
    const parsed = await parseJobDescription("Node.js and TypeScript in Lagos, hybrid.");
    assert.deepEqual(parsed, {
      responsibilities: ["Design APIs"],
      summary: "Backend role.",
      required_skills: ["Node.js", "TypeScript"],
      location: "Lagos",
      work_type: "hybrid",
    });
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
  }
});
