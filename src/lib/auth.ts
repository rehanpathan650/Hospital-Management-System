import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Role, User } from "@prisma/client";
import { prisma } from "./db";
import { tenant } from "./tenant";
import { can, homeFor, type Capability } from "./permissions";
import { log } from "./log";

/**
 * Session model: opaque random token in an HttpOnly cookie; only its SHA-256
 * is stored server-side, so a database leak doesn't yield usable tokens.
 * - absolute lifetime SESSION_DAYS (default 7), idle timeout SESSION_IDLE_MINUTES (default 720)
 * - revoked on logout, on user deactivation, and on password change
 * - cookie: HttpOnly, SameSite=Lax, Secure + "__Host-" prefix in production
 * CSRF: all state changes go through Next.js server actions (POST + Origin/Host
 * check by the framework) or same-site cookies; there are no cookie-authenticated
 * GET endpoints with side effects.
 */
const PROD = process.env.NODE_ENV === "production";
export const SESSION_COOKIE = PROD ? "__Host-hms_session" : "hms_session";
const SESSION_DAYS = Number(process.env.SESSION_DAYS ?? 7);
const IDLE_MS = Number(process.env.SESSION_IDLE_MINUTES ?? 720) * 60_000;
const TOUCH_MS = 5 * 60_000; // write lastSeenAt at most every 5 minutes

export type SessionUser = Pick<User, "id" | "email" | "name" | "role"> & {
  mustChangePassword?: boolean;
  /** The hospital this account belongs to; null only for the platform super admin. */
  hospitalId: string | null;
  hospitalSlug: string | null;
  hospitalName: string | null;
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await prisma.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  // Opportunistic cleanup of this user's expired sessions.
  await prisma.session.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: PROD, path: "/", expires: expiresAt });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const s = await tenant.platform(() => prisma.session.findUnique({ where: { id: hashToken(token) }, select: { userId: true, user: { select: { hospitalId: true } } } }));
    await prisma.session.deleteMany({ where: { id: hashToken(token) } });
    tokenHospital.delete(hashToken(token));
    if (s) await tenant.platform(() => prisma.auditLog.create({ data: { userId: s.userId, hospitalId: s.user.hospitalId, action: "LOGOUT", entityType: "User", entityId: s.userId } })).catch(() => {});
  }
  jar.delete(SESSION_COOKIE);
}

/** Revoke every session of a user (password change, deactivation). */
export async function revokeSessions(userId: string, exceptCurrent = false) {
  let keep: string | undefined;
  if (exceptCurrent) {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    keep = token ? hashToken(token) : undefined;
  }
  await prisma.session.deleteMany({ where: { userId, ...(keep ? { id: { not: keep } } : {}) } });
}

/** Cached per request so a page and its components share one lookup. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = hashToken(token);
  // Sign-in state is platform-level: read it without a hospital filter.
  const session = await tenant.platform(() => prisma.session.findUnique({
    where: { id },
    include: { user: { select: { id: true, email: true, name: true, role: true, active: true, mustChangePassword: true, hospitalId: true, hospital: { select: { slug: true, name: true, status: true } } } } },
  }));
  const now = Date.now();
  if (!session || session.expiresAt.getTime() < now || !session.user.active) return null;
  // A suspended hospital's staff are signed out everywhere until it is reactivated.
  if (session.user.hospitalId && session.user.hospital?.status !== "ACTIVE") return null;
  if (session.user.role !== "SUPER_ADMIN" && !session.user.hospitalId) return null;
  if (now - session.lastSeenAt.getTime() > IDLE_MS) {
    await prisma.session.deleteMany({ where: { id } });
    return null;
  }
  if (now - session.lastSeenAt.getTime() > TOUCH_MS) {
    await prisma.session.updateMany({ where: { id }, data: { lastSeenAt: new Date(now) } });
  }
  const { email, name, role, mustChangePassword, hospitalId, hospital } = session.user;
  remember(id, hospitalId);
  return { id: session.user.id, email, name, role, mustChangePassword, hospitalId, hospitalSlug: hospital?.slug ?? null, hospitalName: hospital?.name ?? null };
});

/**
 * Hospital of the current request, for automatic query isolation (lib/db.ts).
 * A user's hospital never changes, so token -> hospital is kept briefly in memory to avoid a lookup per query.
 * This only decides WHICH hospital's rows are visible; whether the session is valid is still checked by
 * requirePage/requireCap on every request.
 */
const tokenHospital = new Map<string, { h: string | null; at: number }>();
const TOKEN_CACHE_MS = 60_000;
function remember(id: string, h: string | null) {
  if (tokenHospital.size > 5000) tokenHospital.clear();
  tokenHospital.set(id, { h, at: Date.now() });
}
export async function requestHospitalId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = hashToken(token);
  const hit = tokenHospital.get(id);
  if (hit && Date.now() - hit.at < TOKEN_CACHE_MS) return hit.h;
  return (await getCurrentUser())?.hospitalId ?? null;
}

// Hash of a random value (same cost factor as real hashes), so unknown accounts
// take as long as wrong passwords and response timing doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString("hex"), 12); // same cost as stored hashes

export async function verifyCredentials(email: string, password: string) {
  // Email is unique across the whole platform, so sign-in looks across hospitals.
  const user = await tenant.platform(() => prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, include: { hospital: { select: { status: true, slug: true } } } }));
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!ok || !user || !user.active) return null;
  if (user.hospitalId && user.hospital?.status !== "ACTIVE") return null;
  return user;
}

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) {
    super(message);
  }
}

/** For pages: redirect to login when signed out, to the role's home when forbidden. */
export async function requirePage(cap?: Capability): Promise<SessionUser> {
  const user = await getCurrentUser();
  // An expired session at the root address shows the product page, like any other visitor.
  if (!user) redirect((await headers()).get("x-pathname") === "/" ? "/welcome" : "/login");
  // An issued (temporary) password must be replaced before anything else.
  if (user.mustChangePassword) redirect("/change-password");
  // The platform owner works in /platform and never inside a hospital's records.
  if (user.role === "SUPER_ADMIN") redirect("/platform");
  if (cap && !can(user.role, cap)) {
    await logDenied(user, cap, "page");
    redirect(`${homeFor(user.role)}?denied=1`);
  }
  return user;
}

/** For server actions and API routes: throws AuthError. */
export async function requireCap(cap: Capability, context = "api"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError(401, "Your session has expired. Sign in again.");
  if (user.mustChangePassword) throw new AuthError(403, "Choose a new password before continuing.");
  if (!can(user.role, cap)) {
    await logDenied(user, cap, context);
    throw new AuthError(403, "You don't have permission to do that.");
  }
  return user;
}

/** Denied attempts are audited with outcome "denied" (no record content). */
async function logDenied(user: SessionUser, cap: Capability, context: string) {
  log.warn("access_denied", { userId: user.id, role: user.role, cap, context });
  try {
    await prisma.auditLog.create({ data: { userId: user.id, action: "ACCESS_DENIED", entityType: "Capability", entityId: cap, outcome: "denied", details: { role: user.role, context } } });
  } catch {
    /* never block the response on audit failure */
  }
}

/** For the platform console: signed-in super admin only. */
export async function requirePlatform(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "SUPER_ADMIN") redirect("/");
  return user;
}

export function hasRole(user: SessionUser, ...roles: Role[]) {
  return roles.includes(user.role);
}
