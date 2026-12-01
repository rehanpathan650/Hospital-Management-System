"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { getCurrentUser, AuthError, type SessionUser } from "@/lib/auth";
import { toActionError, type ActionResult } from "@/lib/errors";
import * as platform from "@/lib/platform";

/** Every platform action: signed-in super admin only, never a hospital's staff. */
async function asOwner<T>(fn: (u: SessionUser) => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const u = await getCurrentUser();
    if (!u) throw new AuthError(401, "Your session has expired. Sign in again.");
    if (u.role !== "SUPER_ADMIN" || u.mustChangePassword) throw new AuthError(403, "Only the platform owner can do that.");
    const data = await fn(u);
    revalidatePath("/platform");
    return { ok: true, data, message };
  } catch (e) {
    // Platform forms word their own validation messages in full.
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Please check the form.", code: "VALIDATION", status: 400 };
    return toActionError(e);
  }
}

export async function createHospitalAction(input: { name: string; slug: string; city?: string; adminName: string; adminEmail: string }) {
  return asOwner((u) => platform.createHospital(u, input));
}
export async function setHospitalStatusAction(hospitalId: string, status: "ACTIVE" | "SUSPENDED", reason: string) {
  return asOwner((u) => platform.setHospitalStatus(u, hospitalId, status, reason), status === "SUSPENDED" ? "Hospital suspended. Its staff have been signed out." : "Hospital reactivated.");
}
export async function resetAdminPasswordAction(userId: string) {
  return asOwner((u) => platform.resetAdminPassword(u, userId));
}
