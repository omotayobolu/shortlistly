import assert from "node:assert/strict";
import test from "node:test";
import { clipRequirement, missingLabel, missingMustHaves } from "../utils/missingLabel";

const years = "5+ years of professional backend engineering experience";
const node = "Strong production experience with Node.js and TypeScript";
const postgres = "Hands-on PostgreSQL (schema design, indexing, transactions)";
const board = "Executive and board-level partnership, board reporting, fundraising, budget or P&L.";
const compliance = "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)";

function check(
  requirement: string,
  met: "yes" | "no" | "unclear",
  short_label?: string,
) {
  return {
    requirement,
    met,
    evidence: "",
    ...(short_label !== undefined ? { short_label } : {}),
  };
}

test("missing labels prefer the LLM short_label when present", () => {
  assert.equal(
    missingLabel([
      check(board, "no", "P&L / board reporting"),
      check(compliance, "no", "SOC 2 / ISO 27001"),
      check(years, "yes", "5+ years backend"),
    ]),
    "Missing: P&L / board reporting, SOC 2 / ISO 27001",
  );
  assert.equal(
    missingMustHaves([
      check(node, "no", "Node.js / TypeScript"),
      check(years, "unclear", "5+ years backend"),
    ]),
    "Node.js / TypeScript",
  );
});

test("legacy checks without short_label fall back to a plain word-boundary clip", () => {
  assert.equal(clipRequirement("Hands-on PostgreSQL"), "Hands-on PostgreSQL");
  assert.equal(
    clipRequirement(postgres),
    "Hands-on PostgreSQL (schema design, indexing,…",
  );
  assert.equal(
    clipRequirement("Experience building and leading an engineering organization of 40+ engineers, including managing managers"),
    "Experience building and leading an engineering…",
  );
  assert.equal(
    missingLabel([
      check(years, "no"),
      check(postgres, "no"),
      check(board, "no"),
    ]),
    `Missing: ${clipRequirement(years)}, ${clipRequirement(postgres)}, ${clipRequirement(board)}`,
  );
  assert.equal(missingLabel([check(years, "yes"), check(node, "unclear")]), "");
  assert.equal(missingLabel([]), "");
  assert.equal(missingLabel(null), "");
});

test("empty short_label strings fall back to the clipped requirement", () => {
  assert.equal(
    missingMustHaves([check(board, "no", "   ")]),
    clipRequirement(board),
  );
});
