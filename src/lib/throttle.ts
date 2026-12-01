import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "./db";

/**
 * Login throttle stored in PostgreSQL so it holds across app instances.
 * - per account (email): LOGIN_MAX_FAILURES failures in LOGIN_WINDOW_MINUTES → locked for LOGIN_LOCK_MINUTES
 * - per client IP: 4× the per-account limit (slows credential stuffing across accounts)
 * Keys are hashed so the table holds no raw emails or IPs.
 */
const MAX = Number(process.env.LOGIN_MAX_FAILURES ?? 5);
const WINDOW_MS = Number(process.env.LOGIN_WINDOW_MINUTES ?? 15) * 60_000;
const LOCK_MS = Number(process.env.LOGIN_LOCK_MINUTES ?? 15) * 60_000;

const key = (kind: string, v: string) => `${kind}:${createHash("sha256").update(v.trim().toLowerCase()).digest("hex").slice(0, 40)}`;

export function throttleKeys(email: string, ip: string | null) {
  return { account: key("acct", email), ip: ip ? key("ip", ip) : null };
}

/** Returns the remaining lock in ms if any key is locked. */
export async function lockedFor(keys: string[]): Promise<number> {
  const rows = await prisma.loginThrottle.findMany({ where: { key: { in: keys } } });
  const now = Date.now();
  return Math.max(0, ...rows.map((r) => (r.lockedUntil ? r.lockedUntil.getTime() - now : 0)));
}

export async function recordFailure(k: string, limit = MAX) {
  const now = new Date();
  // Atomic upsert + window reset in one statement (safe under concurrent attempts).
  const rows = await prisma.$queryRaw<{ failures: number }[]>`
    INSERT INTO "LoginThrottle" ("key", "failures", "windowStart")
    VALUES (${k}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "failures" = CASE WHEN "LoginThrottle"."windowStart" < ${new Date(now.getTime() - WINDOW_MS)} THEN 1 ELSE "LoginThrottle"."failures" + 1 END,
      "windowStart" = CASE WHEN "LoginThrottle"."windowStart" < ${new Date(now.getTime() - WINDOW_MS)} THEN ${now} ELSE "LoginThrottle"."windowStart" END
    RETURNING "failures"`;
  if ((rows[0]?.failures ?? 0) >= limit) {
    await prisma.loginThrottle.update({ where: { key: k }, data: { lockedUntil: new Date(now.getTime() + LOCK_MS) } });
  }
}

export async function clearFailures(k: string) {
  await prisma.loginThrottle.deleteMany({ where: { key: k } });
}

export const LIMITS = { perAccount: MAX, perIp: MAX * 4 };
