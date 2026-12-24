import assert from "node:assert/strict";
import test from "node:test";
import { dedupeMustHaveChecks, requirementsOverlap } from "../utils/mustHaveChecks";

test("requirements that restate the same must-have overlap", () => {
  const compliance = "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)";
  assert.equal(requirementsOverlap(compliance, "SOC 2 Type II."), true);
  assert.equal(requirementsOverlap(compliance, "ISO 27001."), true);
  assert.equal(requirementsOverlap("Engineering budget / P&L ownership", "Engineering budget / P&L"), true);
  assert.equal(requirementsOverlap("Node.js and TypeScript", "Hands-on PostgreSQL"), false);
});

test("dedupe keeps the longer requirement, worse met status, short_label, and is_core", () => {
  const deduped = dedupeMustHaveChecks([
    {
      requirement: "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)",
      short_label: "SOC 2 / ISO 27001",
      is_core: false,
      met: "unclear",
      evidence: "Mentioned once.",
    },
    {
      requirement: "SOC 2 Type II.",
      short_label: "SOC 2",
      is_core: false,
      met: "no",
      evidence: "Only in skills.",
    },
    {
      requirement: "ISO 27001.",
      short_label: "ISO 27001",
      is_core: false,
      met: "yes",
      evidence: "Skills list.",
    },
    {
      requirement: "Senior engineering leadership",
      short_label: "Senior eng leadership",
      is_core: true,
      met: "yes",
      evidence: "Director role.",
    },
  ]);
  assert.equal(deduped.length, 2);
  assert.equal(
    deduped[0]?.requirement,
    "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)",
  );
  assert.equal(deduped[0]?.met, "no");
  assert.equal(deduped[0]?.short_label, "SOC 2 / ISO 27001");
  assert.equal(deduped[0]?.is_core, false);
  assert.equal(deduped[1]?.requirement, "Senior engineering leadership");
  assert.equal(deduped[1]?.met, "yes");
  assert.equal(deduped[1]?.short_label, "Senior eng leadership");
  assert.equal(deduped[1]?.is_core, true);
});

test("dedupe prefers the short_label from the kept longer requirement", () => {
  const deduped = dedupeMustHaveChecks([
    {
      requirement: "Engineering budget / P&L",
      short_label: "P&L",
      is_core: false,
      met: "no",
      evidence: "Skills only.",
    },
    {
      requirement: "Executive and board-level partnership, board reporting, fundraising, budget or P&L",
      short_label: "P&L / board reporting",
      is_core: false,
      met: "unclear",
      evidence: "Board work shown without engineering budget.",
    },
  ]);
  assert.equal(deduped.length, 1);
  assert.match(deduped[0]?.requirement ?? "", /Executive and board-level/);
  assert.equal(deduped[0]?.met, "no");
  assert.equal(deduped[0]?.short_label, "P&L / board reporting");
});

test("dedupe sets is_core true if any collapsed check was core", () => {
  const deduped = dedupeMustHaveChecks([
    {
      requirement: "Senior engineering leadership",
      short_label: "Senior eng leadership",
      is_core: false,
      met: "yes",
      evidence: "Director title.",
    },
    {
      requirement: "10+ years in technology with at least 5+ years in senior engineering leadership",
      short_label: "10+ years tech leadership",
      is_core: true,
      met: "no",
      evidence: "Only three years shown.",
    },
  ]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0]?.is_core, true);
  assert.equal(deduped[0]?.met, "no");
  assert.match(deduped[0]?.requirement ?? "", /10\+ years/);
});
