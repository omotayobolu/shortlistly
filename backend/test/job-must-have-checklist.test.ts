import assert from "node:assert/strict";
import test from "node:test";
import {
  JOB_MUST_HAVE_CHECKLIST_INSTRUCTIONS,
  MAX_CORE_MUST_HAVES,
  alignChecksToLockedChecklist,
  buildJobMustHaveChecklistRequest,
  capCoreMustHaves,
  hasExtractedJobMustHaveChecklist,
  jobMustHaveChecklistFromResponse,
  parseJobMustHaveChecklist,
  readStoredJobMustHaveChecklist,
} from "../utils/jobMustHaveChecklist";

const checklist = {
  must_haves: [
    {
      requirement: "10+ years in technology with at least 5+ years in senior engineering leadership",
      short_label: "10+ years tech leadership",
      is_core: true,
    },
    {
      requirement: "Hands-on experience with Python and Django",
      short_label: "Python / Django",
      is_core: true,
    },
    {
      requirement: "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)",
      short_label: "SOC 2 / ISO 27001",
      is_core: true,
    },
    {
      requirement: "Experience presenting to the board and owning P&L",
      short_label: "P&L / board reporting",
      is_core: true,
    },
    {
      requirement: "B2B SaaS or fintech domain experience",
      short_label: "B2B / fintech",
      is_core: false,
    },
  ],
};

test("job checklist instructions prefer Must-Have sections and cap is_core", () => {
  assert.match(JOB_MUST_HAVE_CHECKLIST_INSTRUCTIONS, /Must-Have, Must-haves, Must Have Requirements, or Requirements section/);
  assert.match(JOB_MUST_HAVE_CHECKLIST_INSTRUCTIONS, /Do not add separate rows from a Required Skills/);
  assert.match(JOB_MUST_HAVE_CHECKLIST_INSTRUCTIONS, /at most 1-2 true foundational disqualifiers/);
  assert.match(JOB_MUST_HAVE_CHECKLIST_INSTRUCTIONS, /Never mark more than 2 items as is_core true/);
  assert.match(JOB_MUST_HAVE_CHECKLIST_INSTRUCTIONS, /board or budget reporting/);
  assert.equal(MAX_CORE_MUST_HAVES, 2);
});

test("capCoreMustHaves keeps only the first two core flags", () => {
  const capped = capCoreMustHaves(checklist.must_haves);
  assert.equal(capped.filter((item) => item.is_core).length, 2);
  assert.equal(capped[0]?.is_core, true);
  assert.equal(capped[1]?.is_core, true);
  assert.equal(capped[2]?.is_core, false);
  assert.equal(capped[3]?.is_core, false);
  assert.equal(capped[4]?.is_core, false);
});

test("parseJobMustHaveChecklist dedupes, caps cores, and rejects invalid payloads", () => {
  const parsed = parseJobMustHaveChecklist({
    must_haves: [
      ...checklist.must_haves,
      {
        requirement: "SOC 2 Type II.",
        short_label: "SOC 2",
        is_core: true,
      },
    ],
  });
  assert.equal(parsed.length, 5);
  assert.equal(parsed.filter((item) => item.is_core).length, 2);
  assert.match(parsed.find((item) => item.short_label.includes("SOC"))?.requirement ?? "", /SOC 2 Type II/);
  assert.throws(() => parseJobMustHaveChecklist({ must_haves: [{ requirement: "x" }] }), /Invalid job must-have checklist JSON/);
});

test("null means not extracted; [] means extracted with no requirements", () => {
  assert.equal(hasExtractedJobMustHaveChecklist(null), false);
  assert.equal(hasExtractedJobMustHaveChecklist(undefined), false);
  assert.equal(hasExtractedJobMustHaveChecklist("not-an-array"), false);
  assert.equal(hasExtractedJobMustHaveChecklist([]), true);
  assert.equal(hasExtractedJobMustHaveChecklist(checklist.must_haves), true);
  assert.deepEqual(readStoredJobMustHaveChecklist(null), []);
  assert.deepEqual(readStoredJobMustHaveChecklist([]), []);
  assert.deepEqual(readStoredJobMustHaveChecklist("not-an-array"), []);
  assert.deepEqual(readStoredJobMustHaveChecklist([{ requirement: "  ", short_label: "X", is_core: true }]), []);
  const locked = readStoredJobMustHaveChecklist(checklist.must_haves);
  assert.equal(locked.length, 5);
  assert.equal(locked.filter((item) => item.is_core).length, 2);
});

test("alignChecksToLockedChecklist forces job labels and is_core onto CV met/evidence", () => {
  const locked = parseJobMustHaveChecklist(checklist);
  const aligned = alignChecksToLockedChecklist([
    {
      requirement: "10+ years tech leadership rewritten by the CV model",
      short_label: "Leadership",
      is_core: false,
      met: "yes",
      evidence: "Director since 2016.",
    },
    {
      requirement: "Python / Django",
      short_label: "Django",
      is_core: false,
      met: "unclear",
      evidence: "Only in skills list.",
    },
    {
      requirement: "SOC 2 Type II or ISO 27001",
      short_label: "Compliance",
      is_core: true,
      met: "no",
      evidence: "Not shown.",
    },
  ], locked);
  assert.equal(aligned.length, locked.length);
  assert.equal(aligned[0]?.requirement, locked[0]?.requirement);
  assert.equal(aligned[0]?.short_label, locked[0]?.short_label);
  assert.equal(aligned[0]?.is_core, true);
  assert.equal(aligned[0]?.met, "yes");
  assert.equal(aligned[1]?.is_core, true);
  assert.equal(aligned[1]?.met, "unclear");
  assert.equal(aligned[2]?.is_core, false);
  assert.equal(aligned[2]?.met, "no");
  assert.equal(aligned[3]?.met, "unclear");
  assert.equal(aligned[3]?.evidence, "");
});

test("job checklist request uses structured responses output", () => {
  const request = buildJobMustHaveChecklistRequest("CTO\nMust-haves:\n- 10+ years leadership");
  assert.equal(request.store, false);
  assert.equal(request.text.format.strict, true);
  assert.equal(request.text.format.name, "job_must_have_checklist");
  assert.match(JSON.stringify(request), /10\+ years leadership/);
  const fromResponse = jobMustHaveChecklistFromResponse({
    status: "completed",
    output: [{
      type: "message",
      content: [{ type: "output_text", text: JSON.stringify(checklist) }],
    }],
  });
  assert.equal(fromResponse.filter((item) => item.is_core).length, 2);
});
