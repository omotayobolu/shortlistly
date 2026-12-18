// A years bar is "5+ years of professional … experience", not "2+ years of Kubernetes".
const YEARS_REQUIREMENT = /\b\d+\s*\+?\s*years?'?(?:\s+of\s+|\s+)(?:professional\s+)?(?:(?:backend|software|engineering|relevant|industry|work)\s+)*experience\b/i;

// Longer names come first so "javascript" is not read as "java", and "golang" is not read as "go".
const STACK_TOKEN = /\b(javascript|typescript|node(?:\.js)?|python|django|flask|fastapi|kotlin|golang|ruby|rails|php|laravel|c#|\.net|dotnet|rust|scala|elixir|clojure|swift|react|angular|vue|spring|java|go)\b/gi;

const CLIP_LENGTH = 32;

function shortYears(requirement: string): string | null {
  if (!YEARS_REQUIREMENT.test(requirement)) return null;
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

function clip(requirement: string): string {
  const plain = requirement.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  if (plain.length <= CLIP_LENGTH) return plain;
  const tail = plain.match(/([A-Z][A-Za-z0-9.+#]*(?:\s+[A-Z][A-Za-z0-9.+#]*)*)$/);
  const phrase = tail?.[1];
  if (phrase !== undefined && phrase.length >= 2 && phrase.length <= CLIP_LENGTH) return phrase;
  const acronyms = plain.match(/\b[A-Z]{2,}\b/g);
  if (acronyms !== null && acronyms.length > 0) return [...new Set(acronyms)].join("/");
  const cut = plain.slice(0, CLIP_LENGTH);
  const space = cut.lastIndexOf(" ");
  const base = space > 12 ? cut.slice(0, space) : cut;
  return `${base.trim()}…`;
}

export function shortRequirement(requirement: string): string {
  return shortYears(requirement) ?? (stackNames(requirement).join("/") || clip(requirement));
}

// The joined "no" requirements, shortened. Empty when nothing is marked "no".
export function missingMustHaves(checks: unknown): string {
  if (!Array.isArray(checks)) return "";
  const parts: string[] = [];
  for (const check of checks) {
    if (typeof check !== "object" || check === null) continue;
    const met = (check as { met?: unknown }).met;
    const requirement = (check as { requirement?: unknown }).requirement;
    if (met !== "no" || typeof requirement !== "string") continue;
    const text = requirement.trim();
    if (text === "") continue;
    parts.push(shortRequirement(text));
  }
  return parts.join(", ");
}

// The shortlist label. "unclear" is left out. No checks, or no "no" checks, is "".
export function missingLabel(checks: unknown): string {
  const missing = missingMustHaves(checks);
  return missing === "" ? "" : `Missing: ${missing}`;
}
