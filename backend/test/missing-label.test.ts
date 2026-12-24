import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { missingLabel, missingMustHaves, shortRequirement } from "../utils/missingLabel";

const years = "5+ years of professional backend engineering experience";
const node = "Strong production experience with Node.js and TypeScript";
const postgres = "Hands-on PostgreSQL (schema design, indexing, transactions)";
const rest = "Experience designing and documenting REST APIs";
const aws = "Practical AWS experience in production";
const tests = "A clear testing habit (unit and integration tests)";

function check(requirement: string, met: "yes" | "no" | "unclear") {
  return { requirement, met, evidence: "" };
}

test("a years bar shortens to the number, and a stack requirement keeps the language names", () => {
  assert.equal(shortRequirement(years), "5+ years…");
  assert.equal(shortRequirement(node), "Node.js/TypeScript");
  assert.equal(shortRequirement(postgres), "Hands-on PostgreSQL");
  assert.equal(shortRequirement(rest), "REST APIs");
  assert.equal(shortRequirement(aws), "AWS");
  assert.equal(shortRequirement(tests), "A clear testing habit");
  assert.equal(shortRequirement("2+ years of Kubernetes experience"), "2+ years of Kubernetes experience");
  assert.equal(
    shortRequirement("2+ years of hands-on Kubernetes cluster operations in production environments"),
    "2+ years of hands-on Kubernetes cluster…",
  );
  assert.equal(shortRequirement("Production experience with Java and Spring"), "Java/Spring");
});

test("P&L and compliance acronyms stay intact instead of becoming L. or mid-phrase cuts", () => {
  assert.equal(
    shortRequirement("Engineering budget / P&L ownership or direct board-level technical reporting."),
    "P&L",
  );
  assert.equal(
    shortRequirement("Executive and board-level partnership, board reporting, fundraising, budget or P&L."),
    "P&L",
  );
  assert.equal(
    shortRequirement("Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)"),
    "SOC 2 Type II/ISO 27001",
  );
  assert.equal(shortRequirement("B2B SaaS or regulated fintech/enterprise product delivery"), "B2B");
  assert.equal(
    missingLabel([
      check("Executive and board-level partnership, board reporting, fundraising, budget or P&L.", "no"),
      check("Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)", "no"),
    ]),
    "Missing: P&L, SOC 2 Type II/ISO 27001",
  );
  assert.equal(
    shortRequirement("Experience building and leading an engineering organization of 40+ engineers, including managing managers"),
    "Experience building and leading an engineering…",
  );
});

test("the label lists only checks marked no", () => {
  assert.equal(missingLabel([check(years, "yes"), check(node, "unclear")]), "");
  assert.equal(missingLabel([]), "");
  assert.equal(missingLabel(null), "");
  assert.equal(missingMustHaves([check(node, "no"), check(years, "unclear")]), "Node.js/TypeScript");
  assert.equal(missingLabel([check(years, "no"), check(postgres, "no")]), "Missing: 5+ years…, Hands-on PostgreSQL");
});

test("Payhaven labels illustrate the fixture, including its estimated checks", () => {
  const file = JSON.parse(readFileSync(
    path.join(__dirname, "fixtures/payhaven/final-score-2026-12-06.json"),
    "utf8",
  )) as { candidates: Array<{ name: string; checks: unknown }> };
  const labels = Object.fromEntries(file.candidates.map((candidate) => [candidate.name, missingLabel(candidate.checks)]));
  assert.equal(labels["Alexander Grant"], "Missing: 5+ years…");
  assert.equal(labels["Kwame Asante"], "Missing: Node.js/TypeScript");
  assert.equal(labels["Adaeze Okafor"], "");
  assert.equal(labels["Tunde Balogun"], "");
  assert.equal(labels["Sarah Chen"], "Missing: Node.js/TypeScript");
  assert.equal(labels["Chioma Nwosu"], "Missing: Hands-on PostgreSQL");
  assert.equal(labels["Ibrahim Bello"], "Missing: 5+ years…, Hands-on PostgreSQL, AWS, A clear testing habit");
  assert.equal(labels["Priya Sharma"], "Missing: 5+ years…, Node.js/TypeScript, Hands-on PostgreSQL, REST APIs, A clear testing habit");
  assert.equal(labels["Fatima Abdullahi"], "Missing: 5+ years…, Node.js/TypeScript, Hands-on PostgreSQL, REST APIs, AWS, A clear testing habit");
  assert.equal(labels["Emily Walsh"], labels["Fatima Abdullahi"]);
});
