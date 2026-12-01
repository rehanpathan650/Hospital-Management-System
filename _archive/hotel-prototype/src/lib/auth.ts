import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Role, User } from "@prisma/client";
import { prisma } from "./db";
import { can, homeFor, type Capability } from "./permissions";

export const SESSION_COOKIE = "hms_session";
const SESSION_DAYS = 7;

export type SessionUser = Pick<User, "id" | "email" | "name" | "role">;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await prisma.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: { select: { id: true, email: true, name: true, role: true, active: true } } },
  });
  if (!session || session.expiresAt < new Date() || !session.user.active) return null;
  const { active: _a, ...user } = session.user;
  return user;
}

export async function verifyCredentials(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || !user.active) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? user : null;
}

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) {
    super(message);
  }
}

/** For pages: redirect to login when signed out, to the role's home when forbidden. */
export async function requirePage(cap?: Capability): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (cap && !can(user.role, cap)) redirect(`${homeFor(user.role)}?denied=1`);
  return user;
}

/** For server actions and API routes: throws AuthError. */
export async function requireCap(cap: Capability): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError(401, "Your session has expired. Sign in again.");
  if (!can(user.role, cap)) throw new AuthError(403, "You don't have permission to do that.");
  return user;
}

export function hasRole(user: SessionUser, ...roles: Role[]) {
  return roles.includes(user.role);
}
