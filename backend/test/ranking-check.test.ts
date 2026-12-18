import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  formatRankingReport,
  loadRankingFile,
  rankByFinalScore,
  rankBySimilarity,
  type MustHaveCounts,
} from "../scripts/checkRanking";
import { matchPercent } from "../utils/matchPercent";
import { finalScore } from "../utils/mustHaveScore";

const fixturesDir = path.join(__dirname, "fixtures/payhaven");
const baselinePath = path.join(fixturesDir, "baseline-2026-12-06.json");
const finalScorePath = path.join(fixturesDir, "final-score-2026-12-06.json");

const cvFiles = [
  "01-adaeze-okafor.pdf",
  "02-tunde-balogun.pdf",
  "03-chioma-nwosu.pdf",
  "04-sarah-chen.docx",
  "05-ibrahim-bello.pdf",
  "06-priya-sharma.docx",
  "07-kwame-asante.pdf",
  "08-fatima-abdullahi.docx",
  "09-emily-walsh.pdf",
  "10-alexander-grant.docx",
];

type ExpectedCandidate = {
  name: string;
  file: string;
  score: string;
  appRank: number;
  intendedRank: number;
  difference: number;
  mustHave: MustHaveCounts | null;
};

const expected: ExpectedCandidate[] = [
  { name: "Adaeze Okafor", file: "01-adaeze-okafor.pdf", score: "0.7167", appRank: 1, intendedRank: 1, difference: 0, mustHave: { yes: 6, no: 0, unclear: 0 } },
  { name: "Tunde Balogun", file: "02-tunde-balogun.pdf", score: "0.7031", appRank: 2, intendedRank: 2, difference: 0, mustHave: { yes: 6, no: 0, unclear: 0 } },
  { name: "Chioma Nwosu", file: "03-chioma-nwosu.pdf", score: "0.7030", appRank: 3, intendedRank: 3, difference: 0, mustHave: null },
  { name: "Kwame Asante", file: "07-kwame-asante.pdf", score: "0.6691", appRank: 4, intendedRank: 6, difference: -2, mustHave: null },
  { name: "Ibrahim Bello", file: "05-ibrahim-bello.pdf", score: "0.6441", appRank: 5, intendedRank: 5, difference: 0, mustHave: { yes: 0, no: 4, unclear: 2 } },
  { name: "Alexander Grant", file: "10-alexander-grant.docx", score: "0.6249", appRank: 6, intendedRank: 8, difference: -2, mustHave: { yes: 0, no: 1, unclear: 5 } },
  { name: "Sarah Chen", file: "04-sarah-chen.docx", score: "0.5906", appRank: 7, intendedRank: 4, difference: 3, mustHave: { yes: 5, no: 1, unclear: 0 } },
  { name: "Priya Sharma", file: "06-priya-sharma.docx", score: "0.5531", appRank: 8, intendedRank: 7, difference: 1, mustHave: { yes: null, no: 5, unclear: 1 } },
  { name: "Fatima Abdullahi", file: "08-fatima-abdullahi.docx", score: "0.4893", appRank: 9, intendedRank: 9, difference: 0, mustHave: { yes: 0, no: 6, unclear: 0 } },
  { name: "Emily Walsh", file: "09-emily-walsh.pdf", score: "0.4318", appRank: 10, intendedRank: 10, difference: 0, mustHave: { yes: 0, no: 6, unclear: 0 } },
];

test("Payhaven fixtures include the ten CVs, job description, and answer key", () => {
  for (const fileName of cvFiles) {
    const filePath = path.join(fixturesDir, fileName);
    assert.equal(statSync(filePath).size > 0, true, fileName);
  }
  const jobDescription = readFileSync(path.join(fixturesDir, "job-description.txt"), "utf8");
  const answerKey = readFileSync(path.join(fixturesDir, "answer-key.md"), "utf8");
  assert.match(jobDescription, /Senior Backend Engineer \(Node\.js\)/);
  assert.match(answerKey, /01-adaeze-okafor\.pdf/);
  assert.match(answerKey, /Alexander Grant/);
});

test("the 6 Dec 2026 baseline reproduces that screening's similarity ranking", () => {
  const loaded = loadRankingFile(baselinePath);
  assert.equal(loaded.length, expected.length);
  for (const candidate of expected) {
    const stored = loaded.find((item) => item.file === candidate.file);
    assert.ok(stored, candidate.file);
    assert.equal(stored.name, candidate.name);
    assert.equal(stored.score.toFixed(4), candidate.score);
    assert.equal(stored.appRank, candidate.appRank);
    assert.equal(stored.intendedRank, candidate.intendedRank);
    assert.deepEqual(stored.mustHave, candidate.mustHave);
  }

  const report = rankBySimilarity(loaded);
  assert.equal(report.spearman.toFixed(3), "0.891");
  assert.ok(Math.abs(report.spearman - (49 / 55)) < 1e-12);
  assert.deepEqual(report.top3, ["Adaeze Okafor", "Tunde Balogun", "Chioma Nwosu"]);
  assert.equal(report.top3Overlap, 3);
  assert.deepEqual(report.top5, [
    "Adaeze Okafor",
    "Tunde Balogun",
    "Chioma Nwosu",
    "Kwame Asante",
    "Ibrahim Bello",
  ]);
  assert.equal(report.top5Overlap, 4);
  assert.deepEqual(report.rows.slice(-2).map((row) => row.name), ["Fatima Abdullahi", "Emily Walsh"]);
  assert.equal(report.alexanderGrantRank, 6);
  assert.deepEqual(
    report.rows.map((row) => ({
      name: row.name,
      score: row.score.toFixed(4),
      appRank: row.appRank,
      intendedRank: row.intendedRank,
      difference: row.difference,
    })),
    expected.map(({ name, score, appRank, intendedRank, difference }) => ({
      name,
      score,
      appRank,
      intendedRank,
      difference,
    })),
  );

  const text = formatRankingReport(report);
  assert.match(text, /Spearman rank correlation: 0\.891/);
  assert.match(text, /Top-3 overlap: 3\/3 \(Adaeze Okafor, Tunde Balogun, Chioma Nwosu\)/);
  assert.match(text, /Top-5 overlap: 4\/5/);
  assert.match(text, /Alexander Grant's rank: 6/);
  assert.match(text, /Sarah Chen\s+0\.5906\s+7\s+4\s+\+3/);
  assert.match(text, /Kwame Asante\s+0\.6691\s+4\s+6\s+-2/);
});

test("the final score ranks Alexander outside the top 5 and moves Sarah up", () => {
  const loaded = loadRankingFile(finalScorePath);
  const similarity = rankBySimilarity(loaded);
  assert.equal(similarity.spearman.toFixed(3), "0.891");
  assert.equal(similarity.alexanderGrantRank, 6);

  const report = rankByFinalScore(loaded);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "Adaeze Okafor",
    "Tunde Balogun",
    "Chioma Nwosu",
    "Kwame Asante",
    "Sarah Chen",
    "Alexander Grant",
    "Ibrahim Bello",
    "Priya Sharma",
    "Fatima Abdullahi",
    "Emily Walsh",
  ]);
  assert.equal(report.alexanderGrantRank > 5, true);
  assert.equal(report.rows.find((row) => row.name === "Sarah Chen")?.appRank, 5);
  assert.equal(report.rows.find((row) => row.name === "Tunde Balogun")?.appRank, 2);
  assert.equal(report.rows.find((row) => row.name === "Chioma Nwosu")?.appRank, 3);
  assert.equal(report.rows.find((row) => row.name === "Kwame Asante")?.appRank, 4);
  assert.equal(report.spearman.toFixed(3), "0.915");
  assert.equal(report.coreMisses?.includes("Alexander Grant"), true);
  assert.equal(report.coreMisses?.includes("Sarah Chen"), true);
  assert.equal(report.coreMisses?.includes("Chioma Nwosu"), false);
  const text = formatRankingReport(report, "Final score");
  assert.match(text, /Sarah Chen\s+0\.7362\s+5\s+4\s+\+1/);
  assert.match(text, /Alexander Grant's rank: 6/);

  const shown = report.rows.map((row) => {
    const candidate = loaded.find((item) => item.name === row.name);
    if (candidate === undefined) throw new Error(row.name);
    return matchPercent(finalScore(candidate.score, candidate.checks));
  });
  assert.deepEqual(shown, [89, 88, 78, 77, 74, 50, 36, 27, 20, 17]);
  for (let index = 1; index < shown.length; index += 1) {
    assert.equal((shown[index] ?? 0) <= (shown[index - 1] ?? 0), true);
  }
});

test("must-have counts do not change the similarity ranking", () => {
  const loaded = loadRankingFile(baselinePath);
  const wiped = loaded.map((candidate) => ({ ...candidate, mustHave: null }));
  assert.deepEqual(rankBySimilarity(wiped).rows, rankBySimilarity(loaded).rows);
});

test("the ranking check script prints the 6 Dec 2026 baseline", () => {
  const result = spawnSync("npm", ["run", "--silent", "check:ranking"], {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Spearman rank correlation: 0\.891/);
  assert.match(result.stdout, /Top-3 overlap: 3\/3 \(Adaeze Okafor, Tunde Balogun, Chioma Nwosu\)/);
  assert.match(result.stdout, /Top-5 overlap: 4\/5 \(Adaeze Okafor, Tunde Balogun, Chioma Nwosu, Kwame Asante, Ibrahim Bello\)/);
  assert.match(result.stdout, /Alexander Grant's rank: 6/);
  assert.equal(result.stdout.includes("OPENROUTER"), false);
  assert.equal(result.stdout.includes("DATABASE_URL"), false);

  const explicit = spawnSync(process.execPath, ["--import", "tsx", "scripts/checkRanking.ts", baselinePath], {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8",
  });
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.equal(explicit.stdout, result.stdout);
});
