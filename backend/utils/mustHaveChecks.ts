export type MustHaveMet = "yes" | "no" | "unclear";

export type MustHaveCheckInput = {
  requirement: string;
  met: MustHaveMet;
  evidence?: string;
  short_label?: string;
  is_core?: boolean;
};

const MET_RANK: Record<MustHaveMet, number> = { no: 0, unclear: 1, yes: 2 };

function normalizeRequirement(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9&+/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(text: string): Set<string> {
  return new Set(
    normalizeRequirement(text)
      .split(" ")
      .filter((token) => token.length > 1),
  );
}

function overlapRatio(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const token of left) {
    if (right.has(token)) shared += 1;
  }
  return shared / Math.min(left.size, right.size);
}

export function requirementsOverlap(left: string, right: string): boolean {
  const a = normalizeRequirement(left);
  const b = normalizeRequirement(right);
  if (a.length === 0 || b.length === 0) return false;
  if (a === b) return true;

  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  // A short skill restating part of a longer must-have (e.g. "SOC 2 Type II").
  if (shorter.length >= 6 && longer.includes(shorter)) return true;

  const leftTokens = tokens(left);
  const rightTokens = tokens(right);
  if (overlapRatio(leftTokens, rightTokens) >= 0.65) return true;

  // Distinctive short marks (P&L, SOC 2) plus another shared content word.
  const distinctive = [...leftTokens].filter((token) =>
    /^(?:p&l|r&d|soc|iso|b2b|b2c)$/i.test(token) || token.includes("&"));
  return distinctive.some((token) => rightTokens.has(token)
    && [...leftTokens].some((other) => other !== token && rightTokens.has(other)));
}

function worseMet(left: MustHaveMet, right: MustHaveMet): MustHaveMet {
  return MET_RANK[left] <= MET_RANK[right] ? left : right;
}

function readShortLabel(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function mergeIsCore(left?: boolean, right?: boolean): boolean | undefined {
  if (left === true || right === true) return true;
  if (left === false || right === false) return false;
  return undefined;
}

// Collapse Required Skills that restate a Must-Have into one check.
// When merging, keep the longer requirement, worse met status, a short_label,
// and is_core true if any collapsed check was core.
export function dedupeMustHaveChecks<T extends MustHaveCheckInput>(checks: T[]): T[] {
  const out: T[] = [];
  for (const check of checks) {
    const requirement = check.requirement.trim();
    if (requirement === "") continue;
    const shortLabel = readShortLabel(check.short_label);
    const index = out.findIndex((existing) => requirementsOverlap(existing.requirement, requirement));
    if (index < 0) {
      out.push({
        ...check,
        requirement,
        ...(shortLabel !== "" ? { short_label: shortLabel } : {}),
        ...(typeof check.is_core === "boolean" ? { is_core: check.is_core } : {}),
      });
      continue;
    }
    const existing = out[index]!;
    const preferIncoming = requirement.length > existing.requirement.length;
    const keepLonger = preferIncoming ? requirement : existing.requirement;
    const keptLabel = preferIncoming
      ? (shortLabel || readShortLabel(existing.short_label))
      : (readShortLabel(existing.short_label) || shortLabel);
    const isCore = mergeIsCore(existing.is_core, check.is_core);
    const evidence = [existing.evidence, check.evidence]
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .filter((value) => value !== "")
      .join(" ");
    out[index] = {
      ...existing,
      requirement: keepLonger,
      met: worseMet(existing.met, check.met),
      ...(keptLabel !== "" ? { short_label: keptLabel } : {}),
      ...(typeof isCore === "boolean" ? { is_core: isCore } : {}),
      ...(evidence !== "" ? { evidence } : {}),
    };
  }
  return out;
}
