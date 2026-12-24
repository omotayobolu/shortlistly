import { dedupeMustHaveChecks, type MustHaveCheckInput, type MustHaveMet } from "./mustHaveChecks";

// screenings.must_have_checks is a jsonb array of { requirement, met, evidence }.
// met is "yes", "no", or "unclear". A null must-have score means the caller
// keeps the similarity score.

const MUST_HAVE_WEIGHT = 0.6;
const SIMILARITY_WEIGHT = 0.4;

// Years bars for SWE and non-SWE roles. "2+ years of Kubernetes" stays out:
// the domain word must be a professional field, not a tool name alone.
const YEARS_REQUIREMENT = /\b\d+\s*\+?\s*years?'?(?:\s+of\s+|\s+in\s+|\s+)(?:professional\s+)?(?:(?:backend|frontend|full[\s-]?stack|software|engineering|relevant|industry|work|technology|tech|product|finance|operations|data|security)\s+)*(?:experience|leadership)\b/i;

const YEARS_IN_DOMAIN = /\b\d+\s*\+?\s*years?'?\s+in\s+(?:technology|engineering|product|finance|operations|tech)\b/i;

// The main language or application stack. Databases, cloud, and testing are not included.
const STACK_REQUIREMENT = /\b(?:node(?:\.js)?|typescript|javascript|python|django|flask|fastapi|kotlin|golang|go|ruby|rails|php|laravel|c#|\.net|dotnet|rust|scala|elixir|clojure|swift|react|angular|vue|spring|java)\b/i;

// Leadership / level bars for executive and management roles.
const LEADERSHIP_REQUIREMENT = /\b(?:cto|chief technology officer|vp(?:\s+of)?\s+engineering|director(?:\s+of)?\s+engineering|head(?:\s+of)?\s+engineering|senior\s+engineering\s+leadership|engineering\s+leadership|managing\s+managers|manager\s+of\s+managers|(?:building\s+and\s+)?leading\s+(?:an?\s+)?(?:engineering\s+)?(?:organization|organisation|team|org)|(?:\d+\+?\s*(?:engineers|direct\s+reports)))\b/i;

function metOf(check: unknown): MustHaveMet | null {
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

function asCheckInputs(checks: unknown): MustHaveCheckInput[] | null {
  if (!Array.isArray(checks) || checks.length === 0) return null;
  const inputs: MustHaveCheckInput[] = [];
  for (const check of checks) {
    const met = metOf(check);
    const requirement = requirementOf(check);
    if (met === null || requirement === null) return null;
    const shortLabel = (check as { short_label?: unknown }).short_label;
    inputs.push({
      requirement,
      met,
      evidence: typeof (check as { evidence?: unknown }).evidence === "string"
        ? (check as { evidence: string }).evidence
        : "",
      ...(typeof shortLabel === "string" && shortLabel.trim() !== ""
        ? { short_label: shortLabel.trim() }
        : {}),
    });
  }
  return inputs;
}

export function usableMustHaveChecks(checks: unknown): MustHaveCheckInput[] | null {
  const inputs = asCheckInputs(checks);
  if (inputs === null) return null;
  const deduped = dedupeMustHaveChecks(inputs);
  return deduped.length === 0 ? null : deduped;
}

export function isCoreRequirement(requirement: string): boolean {
  return YEARS_REQUIREMENT.test(requirement)
    || YEARS_IN_DOMAIN.test(requirement)
    || STACK_REQUIREMENT.test(requirement)
    || LEADERSHIP_REQUIREMENT.test(requirement);
}

export function mustHaveScore(checks: unknown): number | null {
  const usable = usableMustHaveChecks(checks);
  if (usable === null) return null;
  let yes = 0;
  let unclear = 0;
  for (const check of usable) {
    if (check.met === "yes") yes += 1;
    else if (check.met === "unclear") unclear += 1;
  }
  return (yes + 0.5 * unclear) / usable.length;
}

export function finalScore(similarity: number, checks: unknown): number {
  const mustHave = mustHaveScore(checks);
  if (mustHave === null) return similarity;
  return MUST_HAVE_WEIGHT * mustHave + SIMILARITY_WEIGHT * similarity;
}

// True only for a usable checklist with a "no" on a core requirement.
// "unclear" is not a "no". A missing or unusable checklist is not a "no".
export function missesCoreMustHave(checks: unknown): boolean {
  const usable = usableMustHaveChecks(checks);
  if (usable === null) return false;
  return usable.some((check) => check.met === "no" && isCoreRequirement(check.requirement));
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
