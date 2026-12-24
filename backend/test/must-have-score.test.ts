import assert from "node:assert/strict";
import test from "node:test";
import {
  compareByFinalScore,
  finalScore,
  isCoreRequirement,
  missesCoreMustHave,
  mustHaveScore,
} from "../utils/mustHaveScore";

function check(met: "yes" | "no" | "unclear") {
  return { requirement: "Node.js and TypeScript", met, evidence: "Shown in the work history." };
}

test("all yes checks score 1", () => {
  assert.equal(mustHaveScore([check("yes")]), 1);
  assert.equal(mustHaveScore([check("yes"), check("yes"), check("yes")]), 1);
});

test("all no checks score 0", () => {
  assert.equal(mustHaveScore([check("no")]), 0);
  assert.equal(mustHaveScore([check("no"), check("no")]), 0);
});

test("a mix counts yes fully, unclear halfway, and no in the total", () => {
  assert.equal(mustHaveScore([check("yes"), check("no"), check("unclear")]), 0.5);
  assert.equal(mustHaveScore([check("yes"), check("no")]), 0.5);
  assert.equal(mustHaveScore([check("unclear"), check("unclear")]), 0.5);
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
