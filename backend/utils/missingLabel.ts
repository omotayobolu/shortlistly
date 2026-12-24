import { dedupeMustHaveChecks, type MustHaveCheckInput, type MustHaveMet } from "./mustHaveChecks";

const CLIP_LENGTH = 48;

// Plain word-boundary clip for older stored checks that have no short_label.
export function clipRequirement(requirement: string, max = CLIP_LENGTH): string {
  const plain = requirement.replace(/\s+/g, " ").trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const space = cut.lastIndexOf(" ");
  const base = space > 16 ? cut.slice(0, space) : cut;
  return `${base.trim()}…`;
}

function labelFor(check: MustHaveCheckInput): string {
  const short = check.short_label?.trim();
  if (short) return short;
  return clipRequirement(check.requirement);
}

function readChecks(checks: unknown): MustHaveCheckInput[] {
  if (!Array.isArray(checks)) return [];
  const inputs: MustHaveCheckInput[] = [];
  for (const check of checks) {
    if (typeof check !== "object" || check === null) continue;
    const met = (check as { met?: unknown }).met;
    const requirement = (check as { requirement?: unknown }).requirement;
    if ((met !== "yes" && met !== "no" && met !== "unclear") || typeof requirement !== "string") continue;
    const text = requirement.trim();
    if (text === "") continue;
    const shortLabel = (check as { short_label?: unknown }).short_label;
    inputs.push({
      requirement: text,
      met: met as MustHaveMet,
      evidence: "",
      ...(typeof shortLabel === "string" && shortLabel.trim() !== ""
        ? { short_label: shortLabel.trim() }
        : {}),
    });
  }
  return dedupeMustHaveChecks(inputs);
}

// The joined "no" requirements, shortened. Empty when nothing is marked "no".
export function missingMustHaves(checks: unknown): string {
  return readChecks(checks)
    .filter((check) => check.met === "no")
    .map((check) => labelFor(check))
    .join(", ");
}

// The shortlist label. "unclear" is left out. No checks, or no "no" checks, is "".
export function missingLabel(checks: unknown): string {
  const missing = missingMustHaves(checks);
  return missing === "" ? "" : `Missing: ${missing}`;
}
