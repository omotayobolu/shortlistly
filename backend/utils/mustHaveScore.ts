// screenings.must_have_checks is a jsonb array of { requirement, met, evidence }.
// met is "yes", "no", or "unclear". A null must-have score means the caller
// keeps the similarity score.

const MUST_HAVE_WEIGHT = 0.6;
const SIMILARITY_WEIGHT = 0.4;

// A years bar is "5+ years of professional … experience", not "2+ years of Kubernetes".
const YEARS_REQUIREMENT = /\b\d+\s*\+?\s*years?'?(?:\s+of\s+|\s+)(?:professional\s+)?(?:(?:backend|software|engineering|relevant|industry|work)\s+)*experience\b/i;

// The main language or application stack. Databases, cloud, and testing are not included.
const STACK_REQUIREMENT = /\b(?:node(?:\.js)?|typescript|javascript|python|django|flask|fastapi|kotlin|golang|go|ruby|rails|php|laravel|c#|\.net|dotnet|rust|scala|elixir|clojure|swift|react|angular|vue|spring|java)\b/i;

type Met = "yes" | "no" | "unclear";

function metOf(check: unknown): Met | null {
  if (typeof check !== "object" || check === null) return null;
  const met = (check as { met?: unknown }).met;
  if (met === "yes" || met === "no" || met === "unclear") return met;
  return null;
}

function requirementOf(check: unknown): string | null {
  if (typeof check !== "object" || check === null) return null;
  const requirement = (check as { requirement?: unknown }).requirement;
  return typeof requirement === "string" ? requirement : null;
}

export function isCoreRequirement(requirement: string): boolean {
  return YEARS_REQUIREMENT.test(requirement) || STACK_REQUIREMENT.test(requirement);
}

export function mustHaveScore(checks: unknown): number | null {
  if (!Array.isArray(checks) || checks.length === 0) return null;
  let yes = 0;
  let unclear = 0;
  for (const check of checks) {
    const met = metOf(check);
    if (met === null) return null;
    if (met === "yes") yes += 1;
    else if (met === "unclear") unclear += 1;
  }
  return (yes + 0.5 * unclear) / checks.length;
}

export function finalScore(similarity: number, checks: unknown): number {
  const mustHave = mustHaveScore(checks);
  if (mustHave === null) return similarity;
  return MUST_HAVE_WEIGHT * mustHave + SIMILARITY_WEIGHT * similarity;
}

// True only for a usable checklist with a "no" on a core requirement.
// "unclear" is not a "no". A missing or unusable checklist is not a "no".
export function missesCoreMustHave(checks: unknown): boolean {
  if (mustHaveScore(checks) === null || !Array.isArray(checks)) return false;
  return checks.some((check) => {
    if (metOf(check) !== "no") return false;
    const requirement = requirementOf(check);
    return requirement !== null && isCoreRequirement(requirement);
  });
}

export type RankableScreening = {
  score: number | null;
  checks: unknown;
  distance: number | null;
  createdAt: number;
};

// Unscored rows stay last. A core "no" ranks below everyone who does not have one.
// The blended score orders each group, and similarity, then embedding distance, breaks ties.
export function compareByFinalScore(left: RankableScreening, right: RankableScreening): number {
  const leftUnscored = left.score === null;
  const rightUnscored = right.score === null;
  if (leftUnscored !== rightUnscored) return leftUnscored ? 1 : -1;
  if (left.score === null || right.score === null) return left.createdAt - right.createdAt;

  const leftMiss = missesCoreMustHave(left.checks);
  const rightMiss = missesCoreMustHave(right.checks);
  if (leftMiss !== rightMiss) return leftMiss ? 1 : -1;

  const leftFinal = finalScore(left.score, left.checks);
  const rightFinal = finalScore(right.score, right.checks);
  if (leftFinal !== rightFinal) return rightFinal - leftFinal;
  if (left.score !== right.score) return right.score - left.score;

  const leftDistance = left.distance ?? Number.POSITIVE_INFINITY;
  const rightDistance = right.distance ?? Number.POSITIVE_INFINITY;
  if (leftDistance !== rightDistance) return leftDistance - rightDistance;
  return left.createdAt - right.createdAt;
}
