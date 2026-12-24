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

test("dedupe keeps the longer requirement and the worse met status", () => {
  const deduped = dedupeMustHaveChecks([
    {
      requirement: "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)",
      met: "unclear",
      evidence: "Mentioned once.",
    },
    { requirement: "SOC 2 Type II.", met: "no", evidence: "Only in skills." },
    { requirement: "ISO 27001.", met: "yes", evidence: "Skills list." },
    { requirement: "Senior engineering leadership", met: "yes", evidence: "Director role." },
  ]);
  assert.equal(deduped.length, 2);
  assert.equal(
    deduped[0]?.requirement,
    "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)",
  );
  assert.equal(deduped[0]?.met, "no");
  assert.equal(deduped[1]?.requirement, "Senior engineering leadership");
  assert.equal(deduped[1]?.met, "yes");
});
