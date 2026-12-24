import assert from "node:assert/strict";
import test from "node:test";
import {
  compareByFinalScore,
  finalScore,
  isCoreRequirement,
  missesCoreMustHave,
  mustHaveScore,
} from "../utils/mustHaveScore";

function check(met: "yes" | "no" | "unclear", requirement = "Node.js and TypeScript") {
  return { requirement, met, evidence: "Shown in the work history." };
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

test("core requirements are the years bar and the language or stack", () => {
  assert.equal(isCoreRequirement(years), true);
  assert.equal(isCoreRequirement(node), true);
  assert.equal(isCoreRequirement("Production experience with Java and Spring"), true);
  assert.equal(isCoreRequirement(postgres), false);
  assert.equal(isCoreRequirement("Experience designing and documenting REST APIs"), false);
  assert.equal(isCoreRequirement("Practical AWS experience in production"), false);
  assert.equal(isCoreRequirement("A clear testing habit (unit and integration tests)"), false);
  assert.equal(isCoreRequirement("2+ years of Kubernetes experience"), false);
});

test("core requirements also cover non-SWE leadership and domain years bars", () => {
  const ctoYears = "10+ years in technology with at least 5+ years in senior engineering leadership (CTO, VP Engineering, or Director of Engineering)";
  const orgScale = "Experience building and leading an engineering organization of 40+ engineers, including managing managers";
  const boardBudget = "Engineering budget / P&L ownership or direct board-level technical reporting";
  const compliance = "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)";
  assert.equal(isCoreRequirement(ctoYears), true);
  assert.equal(isCoreRequirement(orgScale), true);
  assert.equal(isCoreRequirement("Senior engineering leadership (CTO, VP Engineering or Director of Engineering)"), true);
  assert.equal(isCoreRequirement(boardBudget), false);
  assert.equal(isCoreRequirement(compliance), false);
  assert.equal(isCoreRequirement("B2B SaaS or regulated fintech/enterprise product delivery"), false);
  assert.equal(missesCoreMustHave([
    { requirement: ctoYears, met: "no" },
    { requirement: orgScale, met: "no" },
    { requirement: compliance, met: "yes" },
  ]), true);
  assert.equal(missesCoreMustHave([
    { requirement: ctoYears, met: "yes" },
    { requirement: orgScale, met: "yes" },
    { requirement: boardBudget, met: "no" },
  ]), false);
});

test("duplicate must-have checks from Required Skills are collapsed before scoring", () => {
  const compliance = "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)";
  const duplicated = [
    { requirement: "10+ years in technology with at least 5+ years in senior engineering leadership", met: "yes" as const },
    { requirement: "Experience building and leading an engineering organization of 40+ engineers", met: "yes" as const },
    { requirement: "Hands-on architectural leadership of high-availability cloud SaaS platforms", met: "yes" as const },
    { requirement: compliance, met: "no" as const },
    { requirement: "Executive and board-level partnership, board reporting, fundraising, budget or P&L", met: "yes" as const },
    { requirement: "B2B SaaS or regulated fintech/enterprise product delivery", met: "yes" as const },
    { requirement: "SOC 2 Type II.", met: "no" as const },
    { requirement: "ISO 27001.", met: "no" as const },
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
    { requirement: years, met: "yes" },
    { requirement: node, met: "yes" },
  ];
  const failsNode = [
    { requirement: years, met: "yes" },
    { requirement: node, met: "no" },
    { requirement: postgres, met: "yes" },
    { requirement: "Experience designing and documenting REST APIs", met: "yes" },
    { requirement: "Practical AWS experience in production", met: "yes" },
    { requirement: "A clear testing habit (unit and integration tests)", met: "yes" },
  ];
  const unclearNode = failsNode.map((item) => item.requirement === node ? { ...item, met: "unclear" } : item);
  assert.equal(missesCoreMustHave(failsNode), true);
  assert.equal(missesCoreMustHave(unclearNode), false);
  assert.equal(missesCoreMustHave([{ requirement: postgres, met: "no" }]), false);
  assert.equal(missesCoreMustHave([]), false);
  const order = compareByFinalScore(
    { score: 0.5, checks: meets, distance: null, createdAt: 0 },
    { score: 0.95, checks: failsNode, distance: null, createdAt: 1 },
  );
  assert.equal(order < 0, true);
  assert.equal(finalScore(0.95, failsNode) > finalScore(0.5, meets), true);
});
