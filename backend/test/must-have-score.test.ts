import assert from "node:assert/strict";
import test from "node:test";
import { mustHaveScore } from "../utils/mustHaveScore";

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
