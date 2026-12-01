import "server-only";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "./db";
import { tenant } from "./tenant";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { generatePassword } from "./passwords";
import { SLUG_RE } from "./hospitals";
import type { SessionUser } from "./auth";

/**
 * Platform (super admin) operations: create, suspend and reactivate hospitals, and issue their admins'
 * temporary passwords. None of this reads clinical records; counts are aggregates only.
 */

const RESERVED = new Set(["login", "platform", "api", "admin", "app", "www", "help", "status", "h", "display", "print"]);

export const NewHospital = z.object({
  name: z.string().trim().min(3, "Enter the hospital's name.").max(120),
  slug: z.string().trim().toLowerCase().min(3, "Use at least 3 characters.").max(40, "Keep it under 40 characters.")
    .regex(SLUG_RE, "Use lowercase letters, numbers and single dashes.")
    .refine((s) => !RESERVED.has(s), "That address is reserved. Choose another."),
  city: z.string().trim().max(120).optional().default(""),
  adminName: z.string().trim().min(2, "Enter the administrator's name.").max(120),
  adminEmail: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
});

export async function hospitalOverview() {
  return tenant.platform(async () => {
    const [hospitals, staff, patients, admins, signIns] = await Promise.all([
      prisma.hospital.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, slug: true, name: true, status: true, createdAt: true } }),
      prisma.user.groupBy({ by: ["hospitalId"], where: { active: true, hospitalId: { not: null } }, _count: { _all: true } }),
      prisma.patient.groupBy({ by: ["hospitalId"], _count: { _all: true } }),
      prisma.user.findMany({ where: { role: "ADMIN", hospitalId: { not: null } }, select: { id: true, name: true, email: true, hospitalId: true, active: true, mustChangePassword: true }, orderBy: { name: "asc" } }),
      prisma.auditLog.groupBy({ by: ["hospitalId"], where: { action: "LOGIN_SUCCEEDED", createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } }, _count: { _all: true } }),
    ]);
    const n = (rows: { hospitalId: string | null; _count: { _all: number } }[], id: string) => rows.find((r) => r.hospitalId === id)?._count._all ?? 0;
    return hospitals.map((h) => ({
      ...h,
      staff: n(staff, h.id),
      patients: n(patients, h.id),
      signIns7d: n(signIns, h.id),
      admins: admins.filter((a) => a.hospitalId === h.id).map(({ hospitalId: _h, ...a }) => { void _h; return a; }),
    }));
  });
}

/** Three-letter number prefix from the hospital name, e.g. "Konkan Coast Hospital" → "KCH". */
function prefixFor(name: string) {
  const letters = name.split(/\s+/).filter(Boolean).map((w) => w[0]!.toUpperCase()).join("").replace(/[^A-Z]/g, "");
  return (letters + "HSP").slice(0, 3);
}

export async function createHospital(actor: SessionUser, input: z.input<typeof NewHospital>) {
  const v = NewHospital.parse(input);
  const password = generatePassword();
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await tenant.platform(async () => {
    if (await prisma.hospital.findUnique({ where: { slug: v.slug } })) throw new DomainError("Another hospital already uses that address.", "VALIDATION");
    if (await prisma.user.findUnique({ where: { email: v.adminEmail } })) throw new DomainError("That email already has an account. Each person needs their own email per hospital.", "VALIDATION");
    return prisma.$transaction(async (tx) => {
      const hospital = await tx.hospital.create({ data: { slug: v.slug, name: v.name } });
      const p = prefixFor(v.name);
      await tx.facilitySettings.create({ data: { hospitalId: hospital.id, name: v.name, address: v.city, mrnPrefix: p, invoicePrefix: `${p}I`, receiptPrefix: `${p}R` } });
      const admin = await tx.user.create({ data: { hospitalId: hospital.id, email: v.adminEmail, name: v.adminName, role: "ADMIN", passwordHash, mustChangePassword: true } });
      await audit(tx, { userId: actor.id, action: "HOSPITAL_CREATED", entityType: "Hospital", entityId: hospital.id, details: { slug: v.slug } });
      return { hospital, admin };
    });
  });
  return { slug: result.hospital.slug, name: result.hospital.name, adminEmail: result.admin.email, password };
}

export async function setHospitalStatus(actor: SessionUser, hospitalId: string, status: "ACTIVE" | "SUSPENDED", reason: string) {
  if (status === "SUSPENDED" && reason.trim().length < 3) throw new DomainError("Give a short reason for suspending.", "VALIDATION");
  return tenant.platform(async () => {
    const h = await prisma.hospital.update({ where: { id: hospitalId }, data: { status } });
    // Suspension signs every member of staff out immediately.
    if (status === "SUSPENDED") await prisma.session.deleteMany({ where: { user: { hospitalId } } });
    await audit(prisma, { userId: actor.id, action: status === "SUSPENDED" ? "HOSPITAL_SUSPENDED" : "HOSPITAL_REACTIVATED", entityType: "Hospital", entityId: hospitalId, reason: reason.trim() || null });
    return { name: h.name };
  });
}

/** New temporary password for one of a hospital's administrators (e.g. they lost theirs). */
export async function resetAdminPassword(actor: SessionUser, userId: string) {
  const password = generatePassword();
  const passwordHash = await bcrypt.hash(password, 12);
  return tenant.platform(async () => {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, email: true, hospitalId: true } });
    if (!u || u.role !== "ADMIN" || !u.hospitalId) throw new DomainError("Only hospital administrators can be reset here.", "VALIDATION");
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { passwordHash, mustChangePassword: true, active: true } }),
      prisma.session.deleteMany({ where: { userId } }),
    ]);
    await audit(prisma, { userId: actor.id, action: "PASSWORD_RESET", entityType: "User", entityId: userId, details: { hospitalId: u.hospitalId } });
    return { email: u.email, password };
  });
}
