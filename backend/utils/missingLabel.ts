import { dedupeMustHaveChecks, type MustHaveCheckInput, type MustHaveMet } from "./mustHaveChecks";

// A years bar is "5+ years of professional … experience", not "2+ years of Kubernetes".
const YEARS_REQUIREMENT = /\b\d+\s*\+?\s*years?'?(?:\s+of\s+|\s+in\s+|\s+)(?:professional\s+)?(?:(?:backend|frontend|full[\s-]?stack|software|engineering|relevant|industry|work|technology|tech|product|finance|operations|data|security)\s+)*(?:experience|leadership)\b/i;
const YEARS_IN_DOMAIN = /\b\d+\s*\+?\s*years?'?\s+in\s+(?:technology|engineering|product|finance|operations|tech)\b/i;

// Longer names come first so "javascript" is not read as "java", and "golang" is not read as "go".
const STACK_TOKEN = /\b(javascript|typescript|node(?:\.js)?|python|django|flask|fastapi|kotlin|golang|ruby|rails|php|laravel|c#|\.net|dotnet|rust|scala|elixir|clojure|swift|react|angular|vue|spring|java|go)\b/gi;

// Keep ampersand acronyms (P&L) and typed standards (SOC 2 Type II) intact.
const NOTABLE_TOKEN = /\b(?:P&L|R&D|B2B|B2C|M&A|SOC\s*2(?:\s+Type\s+[IVX]+)?|ISO\s*\d+|AWS|GCP|Azure|REST(?:\s*APIs?)?|GraphQL|[A-Z]{2,}(?:\s*\d+)?)\b/g;

const CLIP_LENGTH = 48;

function shortYears(requirement: string): string | null {
  if (!YEARS_REQUIREMENT.test(requirement) && !YEARS_IN_DOMAIN.test(requirement)) return null;
  const match = requirement.match(/\b(\d+)\s*(\+)?\s*years?\b/i);
  const years = match?.[1];
  if (years === undefined) return null;
  return `${years}${match?.[2] === "+" ? "+" : ""} years…`;
}

function stackNames(requirement: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  STACK_TOKEN.lastIndex = 0;
  for (const match of requirement.matchAll(STACK_TOKEN)) {
    const name = match[1];
    if (name === undefined) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

function notableTokens(requirement: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  NOTABLE_TOKEN.lastIndex = 0;
  for (const match of requirement.matchAll(NOTABLE_TOKEN)) {
    const raw = match[0].replace(/\s+/g, " ").trim();
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    // Single letters and "L." fragments are never useful labels.
    if (/^[A-Z]\.?$/.test(raw)) continue;
    seen.add(key);
    names.push(raw);
  }
  return names;
}

function softClip(text: string, max = CLIP_LENGTH): string {
  const plain = text.replace(/\s+/g, " ").trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const space = cut.lastIndexOf(" ");
  const base = space > 16 ? cut.slice(0, space) : cut;
  return `${base.trim()}…`;
}

function clip(requirement: string): string {
  const notables = notableTokens(requirement);
  if (notables.length > 0) {
    const joined = notables.join("/");
    if (joined.length <= CLIP_LENGTH) return joined;
    return softClip(joined);
  }

  // Drop parentheticals only after acronyms have been collected from them.
  const plain = requirement.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  if (plain.length <= CLIP_LENGTH) return plain;

  // Trailing title-case phrase, allowing ampersands inside tokens (P&L).
  const tail = plain.match(/([A-Z][A-Za-z0-9.+#]*(?:&[A-Za-z0-9.+#]+)*(?:\s+[A-Z][A-Za-z0-9.+#]*(?:&[A-Za-z0-9.+#]+)*)*)$/);
  const phrase = tail?.[1];
  // Reject fragments like "L." — need a real word (2+ letters).
  if (
    phrase !== undefined
    && phrase.length >= 3
    && phrase.length <= CLIP_LENGTH
    && /[A-Za-z]{2,}/.test(phrase)
  ) {
    return phrase;
  }

  return softClip(plain);
}

export function shortRequirement(requirement: string): string {
  return shortYears(requirement) ?? (stackNames(requirement).join("/") || clip(requirement));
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
    inputs.push({ requirement: text, met: met as MustHaveMet, evidence: "" });
  }
  return dedupeMustHaveChecks(inputs);
}

// The joined "no" requirements, shortened. Empty when nothing is marked "no".
export function missingMustHaves(checks: unknown): string {
  return readChecks(checks)
    .filter((check) => check.met === "no")
    .map((check) => shortRequirement(check.requirement))
    .join(", ");
}

// The shortlist label. "unclear" is left out. No checks, or no "no" checks, is "".
export function missingLabel(checks: unknown): string {
  const missing = missingMustHaves(checks);
  return missing === "" ? "" : `Missing: ${missing}`;
}
