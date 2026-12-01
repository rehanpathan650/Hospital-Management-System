/**
 * Create (or re-issue) the platform owner: the one super admin who opens and suspends hospitals.
 *
 *   npm run platform:owner -- you@yourcompany.test "Your Name"
 *
 * The account gets a random temporary password that must be changed at first sign-in.
 * The password goes only to the git-ignored credentials file in secrets/, never to the terminal.
 * The owner works in /platform and can never open a hospital's patient records.
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { generatePassword, writeCredentialsFile } from "../src/lib/passwords";

const prisma = new PrismaClient();

async function main() {
  const [emailArg, ...nameParts] = process.argv.slice(2);
  const email = (emailArg ?? "").trim().toLowerCase();
  const name = nameParts.join(" ").trim() || "Platform Owner";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Usage: npm run platform:owner -- you@company.test "Your Name"');

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== "SUPER_ADMIN") throw new Error("That email belongs to a hospital staff account. Use a different email for the platform owner.");

  const password = generatePassword();
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name, role: "SUPER_ADMIN", hospitalId: null, passwordHash, mustChangePassword: true },
    update: { passwordHash, mustChangePassword: true, active: true },
  });
  await prisma.session.deleteMany({ where: { userId: user.id } });
  await prisma.auditLog.create({ data: { userId: null, hospitalId: null, action: existing ? "PASSWORD_RESET" : "USER_CREATED", entityType: "User", entityId: user.id, details: { via: "cli", role: "SUPER_ADMIN" } } });

  const db = new URL(process.env.DATABASE_URL ?? "postgresql://x/unknown").pathname.slice(1);
  const file = writeCredentialsFile([{ email, name, role: "SUPER_ADMIN", password }], db);
  console.log(`${existing ? "Re-issued" : "Created"} platform owner ${email} on "${db}". Temporary password written to ${file} (git-ignored). Sign in at /login.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
