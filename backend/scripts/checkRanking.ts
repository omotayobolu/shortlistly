// Ranks a saved screening by cosine similarity and compares that order with
// the intended order. Reads a local JSON file only. Does not score CVs and
// does not call OpenAI, S3, or a database.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { compareByFinalScore, finalScore, missesCoreMustHave } from "../utils/mustHaveScore";

const count = z.number().int().nonnegative().nullable();

const mustHaveSchema = z.strictObject({
  yes: count,
  no: count,
  unclear: count,
});

const storedCheckSchema = z.strictObject({
  requirement: z.string().min(1),
  met: z.enum(["yes", "no", "unclear"]),
  estimated: z.boolean().optional(),
  short_label: z.string().optional(),
  is_core: z.boolean().optional(),
});

const candidateSchema = z.strictObject({
  name: z.string().trim().min(1),
  file: z.string().trim().min(1),
  score: z.number().finite(),
  appRank: z.number().int().positive(),
  intendedRank: z.number().int().positive(),
  mustHave: mustHaveSchema.nullable(),
  checks: z.array(storedCheckSchema).optional(),
});

const rankingFileSchema = z.object({
  evaluatedOn: z.string().min(1).optional(),
  job: z.string().min(1).optional(),
  note: z.string().min(1).optional(),
  candidates: z.array(candidateSchema).min(2),
});

export type MustHaveCounts = z.infer<typeof mustHaveSchema>;
export type RankingCandidate = z.infer<typeof candidateSchema>;

export type RankingRow = {
  name: string;
  file: string;
  score: number;
  appRank: number;
  intendedRank: number;
  difference: number;
};

export type RankingReport = {
  rows: RankingRow[];
  spearman: number;
  top3Overlap: number;
  top5Overlap: number;
  top3: string[];
  top5: string[];
  alexanderGrantRank: number;
  coreMisses?: string[];
};

function assertUnique(candidates: RankingCandidate[], field: "name" | "file"): void {
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const value = candidate[field];
    if (seen.has(value)) throw new Error(`Duplicate ${field}: ${value}`);
    seen.add(value);
  }
}

function assertRanks(candidates: RankingCandidate[], field: "appRank" | "intendedRank"): void {
  const seen = new Set<number>();
  for (const candidate of candidates) {
    const rank = candidate[field];
    if (!seen.has(rank) && rank >= 1 && rank <= candidates.length) {
      seen.add(rank);
      continue;
    }
    throw new Error(`${field} must be the ranks 1..${candidates.length} once each`);
  }
}

export function loadRankingFile(filePath: string): RankingCandidate[] {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf8");
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error
      ? ` (${String(error.code)})`
      : "";
    throw new Error(`Could not read ranking file ${filePath}${code}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error(`Ranking file ${filePath} is not valid JSON`);
  }
  const file = rankingFileSchema.safeParse(parsed);
  if (!file.success) {
    throw new Error(`Invalid ranking file ${filePath}: ${file.error.message}`);
  }
  const candidates = file.data.candidates;
  assertUnique(candidates, "name");
  assertUnique(candidates, "file");
  assertRanks(candidates, "appRank");
  assertRanks(candidates, "intendedRank");
  return candidates;
}

// Equal scores keep the file order and still receive consecutive ranks.
// The 6 Dec 2026 baseline has no tied scores.
export function rankByFinalScore(candidates: RankingCandidate[]): RankingReport {
  if (candidates.some((candidate) => candidate.checks === undefined)) {
    throw new Error("Final-score ranking needs a checks array for every candidate");
  }
  const ranked = candidates.map((candidate, index) => ({ candidate, index }));
  ranked.sort((left, right) => compareByFinalScore({
    score: left.candidate.score,
    checks: left.candidate.checks,
    distance: null,
    createdAt: left.index,
  }, {
    score: right.candidate.score,
    checks: right.candidate.checks,
    distance: null,
    createdAt: right.index,
  }));
  const rows = rowsFromRank(ranked, (candidate) => finalScore(candidate.score, candidate.checks));
  const coreMisses = ranked.flatMap((entry) => (
    missesCoreMustHave(entry.candidate.checks) ? [entry.candidate.name] : []
  ));
  return reportFromRows(rows, coreMisses);
}

export function rankBySimilarity(candidates: RankingCandidate[]): RankingReport {
  const ranked = candidates.map((candidate, index) => ({ candidate, index }));
  ranked.sort((left, right) => {
    if (left.candidate.score !== right.candidate.score) {
      return right.candidate.score - left.candidate.score;
    }
    return left.index - right.index;
  });
  return reportFromRows(rowsFromRank(ranked, (candidate) => candidate.score));
}

function rowsFromRank(
  ranked: Array<{ candidate: RankingCandidate }>,
  scoreOf: (candidate: RankingCandidate) => number,
): RankingRow[] {
  return ranked.map((entry, index) => {
    const appRank = index + 1;
    return {
      name: entry.candidate.name,
      file: entry.candidate.file,
      score: scoreOf(entry.candidate),
      appRank,
      intendedRank: entry.candidate.intendedRank,
      difference: appRank - entry.candidate.intendedRank,
    };
  });
}

function reportFromRows(rows: RankingRow[], coreMisses?: string[]): RankingReport {
  const alexander = rows.find((row) => row.name === "Alexander Grant");
  if (alexander === undefined) {
    throw new Error("Alexander Grant is not in this screening");
  }
  return {
    rows,
    spearman: spearmanRankCorrelation(rows),
    top3Overlap: overlap(rows, 3),
    top5Overlap: overlap(rows, 5),
    top3: rows.slice(0, 3).map((row) => row.name),
    top5: rows.slice(0, 5).map((row) => row.name),
    alexanderGrantRank: alexander.appRank,
    coreMisses,
  };
}

export function spearmanRankCorrelation(rows: RankingRow[]): number {
  const count = rows.length;
  if (count < 2) throw new Error("Spearman correlation needs at least two candidates");
  let sumDSquared = 0;
  for (const row of rows) {
    const difference = row.appRank - row.intendedRank;
    sumDSquared += difference * difference;
  }
  return 1 - (6 * sumDSquared) / (count * (count * count - 1));
}

function overlap(rows: RankingRow[], k: number): number {
  const byScore = new Set(rows.filter((row) => row.appRank <= k).map((row) => row.name));
  let count = 0;
  for (const row of rows) {
    if (row.intendedRank <= k && byScore.has(row.name)) count += 1;
  }
  return count;
}

function formatDifference(difference: number): string {
  return difference > 0 ? `+${difference}` : String(difference);
}

export function formatRankingReport(report: RankingReport, scoreLabel = "Score"): string {
  const headers = ["Candidate", scoreLabel, "App rank", "Intended rank", "Difference"];
  const body = report.rows.map((row) => [
    row.name,
    row.score.toFixed(4),
    String(row.appRank),
    String(row.intendedRank),
    formatDifference(row.difference),
  ]);
  const widths = headers.map((header, column) => {
    const cells = body.map((line) => line[column] ?? "");
    return Math.max(header.length, ...cells.map((cell) => cell.length));
  });
  const render = (cells: string[]): string => cells.map((cell, column) => {
    const width = widths[column] ?? cell.length;
    return column === 0 ? cell.padEnd(width) : cell.padStart(width);
  }).join("  ");
  return [
    render(headers),
    ...body.map(render),
    "",
    `Spearman rank correlation: ${report.spearman.toFixed(3)}`,
    `Top-3 overlap: ${report.top3Overlap}/3 (${report.top3.join(", ")})`,
    `Top-5 overlap: ${report.top5Overlap}/5 (${report.top5.join(", ")})`,
    `Alexander Grant's rank: ${report.alexanderGrantRank}`,
    ...(report.coreMisses === undefined
      ? []
      : [`Core requirement no: ${report.coreMisses.join(", ") || "none"}`]),
  ].join("\n");
}

export function defaultBaselinePath(): string {
  const fromCwd = path.resolve("test/fixtures/payhaven/baseline-2026-12-06.json");
  if (existsSync(fromCwd)) return fromCwd;
  return path.resolve(__dirname, "../test/fixtures/payhaven/baseline-2026-12-06.json");
}

export function defaultFinalScorePath(): string {
  const fromCwd = path.resolve("test/fixtures/payhaven/final-score-2026-12-06.json");
  if (existsSync(fromCwd)) return fromCwd;
  return path.resolve(__dirname, "../test/fixtures/payhaven/final-score-2026-12-06.json");
}

function isCli(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return path.resolve(entry) === path.resolve(__filename);
}

function recordedRanksMatch(candidates: RankingCandidate[], report: RankingReport): boolean {
  return candidates.every((candidate) => {
    const row = report.rows.find((item) => item.name === candidate.name);
    return row !== undefined && row.appRank === candidate.appRank;
  });
}

if (isCli()) {
  try {
    const args = process.argv.slice(2);
    const finalMode = args.includes("--final");
    const requested = args.find((arg) => arg !== "--final");
    const filePath = requested !== undefined
      ? path.resolve(requested)
      : finalMode ? defaultFinalScorePath() : defaultBaselinePath();
    const candidates = loadRankingFile(filePath);
    if (!finalMode) {
      const report = rankBySimilarity(candidates);
      console.log(formatRankingReport(report));
      if (!recordedRanksMatch(candidates, report)) {
        console.error("Recorded app ranks do not follow similarity score order");
        process.exitCode = 1;
      }
    } else {
      const similarity = rankBySimilarity(candidates);
      const report = rankByFinalScore(candidates);
      console.log(formatRankingReport(report, "Final score"));
      console.log(`Similarity-only Spearman: ${similarity.spearman.toFixed(3)}`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
