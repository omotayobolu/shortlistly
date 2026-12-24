import assert from "node:assert/strict";
import test from "node:test";
import {
  compareByFinalScore,
  finalScore,
  missesCoreMustHave,
  mustHaveScore,
} from "../utils/mustHaveScore";

function check(
  met: "yes" | "no" | "unclear",
  requirement = "Node.js and TypeScript",
  extras: { is_core?: boolean; short_label?: string } = {},
) {
  return { requirement, met, evidence: "Shown in the work history.", ...extras };
}

function distinctChecks(...mets: Array<"yes" | "no" | "unclear">) {
  const labels = [
    "Node.js and TypeScript in production",
    "Hands-on PostgreSQL schema design",
    "Practical AWS experience in production",
    "Experience designing REST APIs",
    "A clear unit testing habit",
    "Redis and message queues",
  ];
  return mets.map((met, index) => check(met, labels[index] ?? `Unique specialty ${index}`));
}

test("all yes checks score 1", () => {
  assert.equal(mustHaveScore([check("yes")]), 1);
  assert.equal(mustHaveScore(distinctChecks("yes", "yes", "yes")), 1);
});

test("all no checks score 0", () => {
  assert.equal(mustHaveScore([check("no")]), 0);
  assert.equal(mustHaveScore(distinctChecks("no", "no")), 0);
});

test("a mix counts yes fully, unclear halfway, and no in the total", () => {
  assert.equal(mustHaveScore(distinctChecks("yes", "no", "unclear")), 0.5);
  assert.equal(mustHaveScore(distinctChecks("yes", "no")), 0.5);
  assert.equal(mustHaveScore(distinctChecks("unclear", "unclear")), 0.5);
});

test("an empty list has no must-have score", () => {
  assert.equal(mustHaveScore([]), null);
});

test("null, non-arrays, and unusable checks have no must-have score", () => {
  assert.equal(mustHaveScore(null), null);
  assert.equal(mustHaveScore(undefined), null);
  assert.equal(mustHaveScore({ met: "yes" }), null);
  assert.equal(mustHaveScore("[]"), null);
  assert.equal(mustHaveScore([null]), null);
  assert.equal(mustHaveScore(["yes"]), null);
  assert.equal(mustHaveScore([{ requirement: "Node.js" }]), null);
  assert.equal(mustHaveScore([{ met: "maybe", evidence: "" }]), null);
  assert.equal(mustHaveScore([{ met: "YES" }]), null);
  assert.equal(mustHaveScore([{ met: " yes " }]), null);
  assert.equal(mustHaveScore([check("yes"), { met: "maybe" }]), null);
  assert.equal(mustHaveScore([check("yes"), null]), null);
});

const years = "5+ years of professional backend engineering experience";
const node = "Strong production experience with Node.js and TypeScript";
const postgres = "Hands-on PostgreSQL (schema design, indexing, transactions)";

test("missesCoreMustHave uses is_core from the check, not requirement text", () => {
  assert.equal(missesCoreMustHave([
    check("no", years, { is_core: true }),
    check("yes", postgres, { is_core: false }),
  ]), true);
  assert.equal(missesCoreMustHave([
    check("yes", years, { is_core: true }),
    check("no", postgres, { is_core: false }),
  ]), false);
  assert.equal(missesCoreMustHave([
    check("no", "Bar admission required", { is_core: true }),
  ]), true);
  assert.equal(missesCoreMustHave([
    check("no", "Experience with Salesforce reporting", { is_core: false }),
  ]), false);
});

test("legacy checks without is_core are treated as not core", () => {
  assert.equal(missesCoreMustHave([
    { requirement: years, met: "no" },
    { requirement: node, met: "no" },
  ]), false);
  assert.equal(missesCoreMustHave([
    check("no", years),
    check("no", "Experience building and leading an engineering organization of 40+ engineers"),
  ]), false);
  assert.equal(missesCoreMustHave([
    check("no", years, { is_core: true }),
    check("no", postgres),
  ]), true);
});

test("duplicate must-have checks from Required Skills are collapsed before scoring", () => {
  const compliance = "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)";
  const duplicated = [
    { requirement: "10+ years in technology with at least 5+ years in senior engineering leadership", met: "yes" as const, is_core: true },
    { requirement: "Experience building and leading an engineering organization of 40+ engineers", met: "yes" as const, is_core: true },
    { requirement: "Hands-on architectural leadership of high-availability cloud SaaS platforms", met: "yes" as const, is_core: false },
    { requirement: compliance, met: "no" as const, is_core: false },
    { requirement: "Executive and board-level partnership, board reporting, fundraising, budget or P&L", met: "yes" as const, is_core: false },
    { requirement: "B2B SaaS or regulated fintech/enterprise product delivery", met: "yes" as const, is_core: false },
    { requirement: "SOC 2 Type II.", met: "no" as const, is_core: false },
    { requirement: "ISO 27001.", met: "no" as const, is_core: false },
  ];
  // Without dedupe: (5 + 0) / 8 = 0.625. With dedupe of the three compliance rows: 5/6.
  assert.equal(mustHaveScore(duplicated), 5 / 6);
  const boardDupes = [
    { requirement: "Executive and board-level partnership, board reporting, fundraising, budget or P&L", met: "no" as const },
    { requirement: "Engineering budget / P&L", met: "no" as const },
    { requirement: years, met: "yes" as const },
  ];
  assert.equal(mustHaveScore(boardDupes), 0.5);
});

test("the final score blends must-have and similarity, and keeps similarity when checks are missing", () => {
  assert.equal(finalScore(0.8, [check("yes")]), 0.92);
  assert.equal(finalScore(0.7167, []), 0.7167);
  assert.equal(finalScore(0.7167, null), 0.7167);
});

test("a no on a core requirement ranks below a lower blend that meets it", () => {
  const meets = [
    check("yes", years, { is_core: true }),
    check("yes", node, { is_core: true }),
  ];
  const failsNode = [
    check("yes", years, { is_core: true }),
    check("no", node, { is_core: true }),
    check("yes", postgres, { is_core: false }),
    check("yes", "Experience designing and documenting REST APIs", { is_core: false }),
    check("yes", "Practical AWS experience in production", { is_core: false }),
    check("yes", "A clear testing habit (unit and integration tests)", { is_core: false }),
  ];
  const unclearNode = failsNode.map((item) => item.requirement === node ? { ...item, met: "unclear" as const } : item);
  assert.equal(missesCoreMustHave(failsNode), true);
  assert.equal(missesCoreMustHave(unclearNode), false);
  assert.equal(missesCoreMustHave([check("no", postgres, { is_core: false })]), false);
  assert.equal(missesCoreMustHave([]), false);
  const order = compareByFinalScore(
    { score: 0.5, checks: meets, distance: null, createdAt: 0 },
    { score: 0.95, checks: failsNode, distance: null, createdAt: 1 },
  );
  assert.equal(order < 0, true);
  assert.equal(finalScore(0.95, failsNode) > finalScore(0.5, meets), true);
});
