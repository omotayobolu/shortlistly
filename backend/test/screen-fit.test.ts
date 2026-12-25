import assert from "node:assert/strict";
import test from "node:test";
import {
  SCREEN_FIT_INSTRUCTIONS,
  buildScreenFitRequest,
  parseScreenFit,
  screenFitFromResponse,
  screenFitJsonSchema,
} from "../utils/screenFit";
import { shortlistCsv } from "../utils/shortlistCsv";

const resume = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  phone: "+1 555 0100",
  location: "Lagos",
  professional_summary: "Backend engineer who ships Node APIs.",
  years_of_experience: "6",
  work_experience: [],
  skills: "Node.js",
  certifications: "",
  education: "",
  projects: [],
  languages: [],
  links: [],
  additional_sections: [
    { heading: "Photo", content: "headshot.jpg" },
    { heading: "Publications", content: "Notes on the analytical engine" },
  ],
};

const locked = [{
  requirement: "Node.js",
  short_label: "Node.js",
  is_core: true,
}];

const fit = {
  summary: "The CV shows backend API work that matches the role.",
  strengths: ["Ships Node APIs."],
  gaps: ["No mention of Postgres."],
  must_haves: [{
    requirement: "Node.js",
    short_label: "Node.js",
    is_core: true,
    met: "yes" as const,
    evidence: "Skills list Node.js.",
  }],
};

test("structured screening fit accepts a bounded payload and rejects invalid ones", () => {
  assert.deepEqual(parseScreenFit(fit, locked), fit);
  assert.equal(screenFitJsonSchema.additionalProperties, false);
  assert.deepEqual(screenFitJsonSchema.required, ["summary", "strengths", "gaps", "must_haves"]);
  assert.deepEqual(
    screenFitJsonSchema.properties.must_haves.items.required,
    ["requirement", "short_label", "is_core", "met", "evidence"],
  );
  assert.throws(() => parseScreenFit({ ...fit, summary: "  " }, locked), /Invalid screening fit JSON/);
  assert.throws(() => parseScreenFit({ ...fit, strengths: ["a", "b", "c", "d"] }, locked), /Invalid screening fit JSON/);
  assert.throws(() => parseScreenFit({ ...fit, gaps: ["a", "b", "c", "d"] }, locked), /Invalid screening fit JSON/);
  assert.throws(() => parseScreenFit({
    ...fit,
    must_haves: [{ requirement: "Node.js", short_label: "Node.js", is_core: true, met: "maybe", evidence: "" }],
  }, locked), /Invalid screening fit JSON/);
  assert.throws(() => parseScreenFit({
    ...fit,
    must_haves: [{ requirement: "Node.js", short_label: "Node.js", met: "yes", evidence: "Shown." }],
  }, locked), /Invalid screening fit JSON/);
  assert.throws(() => parseScreenFit({ summary: "Ok.", strengths: [], gaps: [] }, locked), /Invalid screening fit JSON/);
  assert.deepEqual(screenFitFromResponse({
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(fit) }] }],
  }, locked), fit);
  assert.throws(() => screenFitFromResponse({ status: "incomplete", output: [] }, locked), /incomplete/);
});

test("the fit request omits protected attributes and tells the model to ignore them", () => {
  const request = buildScreenFitRequest("Backend engineer, Node.js required", resume, locked);
  const encoded = JSON.stringify(request);
  assert.equal(request.store, false);
  assert.equal(request.text.format.strict, true);
  assert.equal(request.text.format.name, "screening_fit");
  assert.equal(request.instructions, SCREEN_FIT_INSTRUCTIONS);
  assert.equal(encoded.includes("Ada Lovelace"), false);
  assert.equal(encoded.includes("ada@example.com"), false);
  assert.equal(encoded.includes("+1 555 0100"), false);
  assert.equal(encoded.includes("headshot.jpg"), false);
  assert.equal(encoded.includes("Notes on the analytical engine"), true);
  assert.match(SCREEN_FIT_INSTRUCTIONS, /age, date of birth, gender, sex, nationality/);
  assert.match(SCREEN_FIT_INSTRUCTIONS, /photos/);
  assert.match(SCREEN_FIT_INSTRUCTIONS, /A human makes the hiring decision/);
  assert.match(encoded, /Backend engineer, Node.js required/);
  assert.match(encoded, /Locked must-have checklist/);
});

test("a skills list alone is not proof of a must-have, a strength, or a close match", () => {
  assert.match(
    SCREEN_FIT_INSTRUCTIONS,
    /Do not call a CV a close technical match based only on its skills list/,
  );
  assert.match(SCREEN_FIT_INSTRUCTIONS, /Do not turn skills-list items into strengths/);
  assert.match(
    SCREEN_FIT_INSTRUCTIONS,
    /Set met to yes when dated work history shows the requirement/,
  );
  assert.match(
    SCREEN_FIT_INSTRUCTIONS,
    /A skill that appears only in a skills list, with no dated work history behind it, should be marked unclear, not yes/,
  );
  assert.match(
    SCREEN_FIT_INSTRUCTIONS,
    /Set met to no when the dated history shows the requirement is not met/,
  );
  const request = buildScreenFitRequest("Backend engineer, Node.js required", resume, locked);
  assert.match(JSON.stringify(request), /should be marked unclear, not yes/);
});

test("the single CV prompt grades a locked checklist and forces requirement, short_label, and is_core", () => {
  const checklist = [
    {
      requirement: "10+ years in technology with at least 5+ years in senior engineering leadership",
      short_label: "10+ years tech leadership",
      is_core: true,
    },
    {
      requirement: "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)",
      short_label: "SOC 2 / ISO 27001",
      is_core: false,
    },
  ];
  assert.match(SCREEN_FIT_INSTRUCTIONS, /locked must-have checklist/i);
  assert.match(SCREEN_FIT_INSTRUCTIONS, /If the checklist is empty, return an empty must_haves array/);
  assert.match(SCREEN_FIT_INSTRUCTIONS, /Copy requirement, short_label, and is_core from each locked item unchanged/);
  assert.doesNotMatch(SCREEN_FIT_INSTRUCTIONS, /build one checklist for this role/);
  const request = buildScreenFitRequest("CTO role", resume, checklist);
  assert.equal(request.instructions, SCREEN_FIT_INSTRUCTIONS);
  assert.match(JSON.stringify(request), /Locked must-have checklist/);
  assert.match(JSON.stringify(request), /10\+ years tech leadership/);
  const parsed = parseScreenFit({
    summary: "Partial fit.",
    strengths: ["Led engineering."],
    gaps: ["No SOC 2 ownership."],
    must_haves: [
      {
        requirement: "Rewritten leadership bar",
        short_label: "Leadership",
        is_core: false,
        met: "yes",
        evidence: "Director since 2016.",
      },
      {
        requirement: "SOC 2 Type II",
        short_label: "SOC 2",
        is_core: true,
        met: "no",
        evidence: "Not shown.",
      },
    ],
  }, checklist);
  assert.equal(parsed.must_haves.length, 2);
  assert.equal(parsed.must_haves[0]?.requirement, checklist[0]?.requirement);
  assert.equal(parsed.must_haves[0]?.short_label, "10+ years tech leadership");
  assert.equal(parsed.must_haves[0]?.is_core, true);
  assert.equal(parsed.must_haves[0]?.met, "yes");
  assert.equal(parsed.must_haves[1]?.short_label, "SOC 2 / ISO 27001");
  assert.equal(parsed.must_haves[1]?.is_core, false);
  assert.equal(parsed.must_haves[1]?.met, "no");
});

test("an empty locked checklist yields no must_haves without a second prompt path", () => {
  const request = buildScreenFitRequest("Role with no requirements", resume, []);
  assert.equal(request.instructions, SCREEN_FIT_INSTRUCTIONS);
  assert.match(JSON.stringify(request), /Locked must-have checklist/);
  assert.match(JSON.stringify(request), /empty means return no must_haves/);
  const parsed = parseScreenFit({
    summary: "Limited evidence either way.",
    strengths: [],
    gaps: [],
    must_haves: [{
      requirement: "Invented",
      short_label: "Invented",
      is_core: true,
      met: "yes",
      evidence: "Should be dropped.",
    }],
  }, []);
  assert.deepEqual(parsed.must_haves, []);
});

test("parseScreenFit aligns returned rows onto the locked checklist and keeps short_label and is_core", () => {
  const checklist = [
    {
      requirement: "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)",
      short_label: "SOC 2 / ISO 27001",
      is_core: false,
    },
    {
      requirement: "10+ years in technology with at least 5+ years in senior engineering leadership",
      short_label: "10+ years tech leadership",
      is_core: true,
    },
  ];
  const parsed = parseScreenFit({
    summary: "Partial fit for the CTO role.",
    strengths: ["Led a product team."],
    gaps: ["No SOC 2 ownership."],
    must_haves: [
      {
        requirement: "Direct ownership of enterprise security and compliance (SOC 2 Type II or ISO 27001)",
        short_label: "Wrong label",
        is_core: true,
        met: "unclear",
        evidence: "Compliance mentioned without ownership.",
      },
      {
        requirement: "SOC 2 Type II.",
        short_label: "SOC 2",
        is_core: false,
        met: "no",
        evidence: "Only in the skills list.",
      },
      {
        requirement: "10+ years in technology with at least 5+ years in senior engineering leadership",
        short_label: "Wrong leadership",
        is_core: false,
        met: "yes",
        evidence: "Director of Engineering from 2016.",
      },
    ],
  }, checklist);
  assert.equal(parsed.must_haves.length, 2);
  assert.equal(parsed.must_haves[0]?.met, "no");
  assert.match(parsed.must_haves[0]?.requirement ?? "", /SOC 2 Type II/);
  assert.equal(parsed.must_haves[0]?.short_label, "SOC 2 / ISO 27001");
  assert.equal(parsed.must_haves[0]?.is_core, false);
  assert.equal(parsed.must_haves[1]?.short_label, "10+ years tech leadership");
  assert.equal(parsed.must_haves[1]?.is_core, true);
  assert.equal(parsed.must_haves[1]?.met, "yes");
});

test("csv export quotes commas and quotes and neutralizes formula cells", () => {
  const csv = shortlistCsv([{
    name: "=Perfect, Ada",
    email: "ada@example.com",
    fitScore: 100,
    missing: "",
    status: "shortlisted",
    summary: "Fits the role.\nSecond line",
    strengths: ['APIs, billing', 'Said "SQL"'],
    gaps: [],
  }, {
    name: "Waiting",
    email: null,
    fitScore: null,
    missing: "",
    status: "new",
    summary: null,
    strengths: [],
    gaps: [],
  }]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const lines = csv.replace(/^\uFEFF/, "").trim().split("\r\n");
  assert.equal(lines[0], "Name,Email,Fit score,Missing,Status,Summary,Strengths,Gaps");
  assert.equal(lines[1], `"'=Perfect, Ada",ada@example.com,100,,shortlisted,"Fits the role.\nSecond line","APIs, billing | Said ""SQL""",`);
  assert.equal(lines[2], "Waiting,,,,new,,,");
});
