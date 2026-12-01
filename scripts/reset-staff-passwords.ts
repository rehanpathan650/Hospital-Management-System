/**
 * Issue new temporary passwords to staff accounts on an existing database.
 *
 *   npm run accounts:reset                 # every active account
 *   npm run accounts:reset -- a@x b@y      # only these emails
 *
 * Each account gets a random 20-character password, must change it at next sign-in,
 * and is signed out everywhere. Passwords go only to secrets/staff-credentials.local.txt (git-ignored).
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { generatePassword, writeCredentialsFile } from "../src/lib/passwords";

const prisma = new PrismaClient();

async function main() {
  const only = process.argv.slice(2).map((e) => e.trim().toLowerCase()).filter(Boolean);
  const users = await prisma.user.findMany({ where: { active: true, ...(only.length ? { email: { in: only } } : {}) }, orderBy: [{ role: "asc" }, { email: "asc" }] });
  if (!users.length) throw new Error("No matching active accounts.");
  const issued = [];
  for (const u of users) {
    const password = generatePassword();
    await prisma.$transaction([
      prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true } }),
      prisma.session.deleteMany({ where: { userId: u.id } }),
      prisma.auditLog.create({ data: { userId: null, hospitalId: u.hospitalId, action: "PASSWORD_RESET", entityType: "User", entityId: u.id, details: { via: "cli" } } }),
    ]);
    issued.push({ email: u.email, name: u.name, role: u.role, password });
  }
  const db = new URL(process.env.DATABASE_URL ?? "postgresql://x/unknown").pathname.slice(1);
  const file = writeCredentialsFile(issued, db);
  console.log(`Issued ${issued.length} temporary passwords on "${db}". Written to ${file} (git-ignored). Hand them over privately, then delete the file.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
