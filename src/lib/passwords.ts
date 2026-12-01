import { randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Unambiguous characters only (no 0/O, 1/l/I) so issued passwords can be read out or typed from paper. */
const SETS = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%*-_=+?"];

/** A random 20-character password with every character class, from the OS CSPRNG. */
export function generatePassword(length = 20): string {
  const all = SETS.join("");
  const chars = SETS.map((s) => s[randomInt(s.length)]);
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}

const COMMON = ["password", "123456", "qwerty", "letmein", "welcome", "hospital", "sahyadri", "admin", "doctor", "nurse", "changeme", "iloveyou", "abc123", "111111"];

/**
 * Staff password rules (NIST SP 800-63B style): length over complexity, no obvious or personal words.
 * Returns a message to show the user, or null when the password is acceptable.
 */
export function passwordProblem(pw: string, who?: { email?: string; name?: string }): string | null {
  if (pw.length < 12) return "Use at least 12 characters. A short phrase of several words works well.";
  if (pw.length > 128) return "Use at most 128 characters.";
  const lower = pw.toLowerCase();
  if (/^(.)\1+$/.test(pw)) return "Don't repeat one character.";
  if (COMMON.some((c) => lower.includes(c))) return "Avoid common words like “password” or the hospital's name.";
  const personal = [who?.email?.split("@")[0], ...(who?.name ?? "").split(/\s+/)].filter((x): x is string => !!x && x.replace(/\W/g, "").length >= 3);
  if (personal.some((x) => lower.includes(x.toLowerCase().replace(/\W/g, "")))) return "Don't include your name or email.";
  return null;
}

/** Where issued staff passwords are written. The folder is git-ignored; see DEPLOYMENT.md. */
export const CREDENTIALS_FILE = join(process.cwd(), "secrets", "staff-credentials.local.txt");
/** One file per database: the main database uses CREDENTIALS_FILE, others get their name in the file name. */
export const credentialsFileFor = (database: string) =>
  database === "hospital" ? CREDENTIALS_FILE : join(process.cwd(), "secrets", `staff-credentials.${database.replace(/[^\w-]/g, "_")}.local.txt`);

/** Writes issued credentials for an administrator to hand out. Never logged, never committed. */
export function writeCredentialsFile(rows: { email: string; name: string; role: string; password: string }[], database: string, opts: { replace?: boolean } = {}): string {
  const file = credentialsFileFor(database);
  mkdirSync(dirname(file), { recursive: true });
  // A partial reset updates only the accounts it touched; other entries in the file stay.
  const issuedNow = new Set(rows.map((r) => r.email));
  const kept = !opts.replace && existsSync(file)
    ? readFileSync(file, "utf8").split("\n").filter((l) => /^\S+@\S+\s{2,}\S+\s{2,}/.test(l) && !issuedNow.has(l.split(/\s+/)[0]!))
    : [];
  const w = Math.max(...rows.map((r) => r.email.length), ...kept.map((l) => l.split(/\s+/)[0]!.length), 5);
  const body = [
    "STAFF SIGN-IN CREDENTIALS. CONFIDENTIAL.",
    `Database: ${database}`,
    `Issued:   ${new Date().toISOString()}`,
    "",
    "Every password below is temporary: each person must choose their own at first sign-in.",
    "Hand each one over privately, then delete this file. Do not email it or commit it.",
    "",
    ...kept,
    ...rows.map((r) => `${r.email.padEnd(w)}  ${r.password}  ${r.role.padEnd(13)} ${r.name}`),
    "",
  ].join("\n");
  writeFileSync(file, body, { encoding: "utf8", mode: 0o600 });
  return file;
}
