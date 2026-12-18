// screenings.must_have_checks is a jsonb array of { requirement, met, evidence }.
// met is "yes", "no", or "unclear". A null result means there is no must-have
// score, so the caller keeps the similarity score.

type Met = "yes" | "no" | "unclear";

function metOf(check: unknown): Met | null {
  if (typeof check !== "object" || check === null) return null;
  const met = (check as { met?: unknown }).met;
  if (met === "yes" || met === "no" || met === "unclear") return met;
  return null;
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
