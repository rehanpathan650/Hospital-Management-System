/**
 * Open a hospital from the command line (same result as "Add hospital" in /platform).
 *
 *   npm run platform:hospital -- <slug> "<Hospital name>" <admin-email> "<Admin name>" ["<City or address>"]
 *
 * Creates the hospital, its settings and its first administrator with a random temporary password
 * (changed at first sign-in). The password goes only to the git-ignored credentials file in secrets/.
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { generatePassword, writeCredentialsFile } from "../src/lib/passwords";

const prisma = new PrismaClient();
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function main() {
  const [slug, name, emailArg, adminName, city = ""] = process.argv.slice(2);
  const email = (emailArg ?? "").trim().toLowerCase();
  if (!slug || !SLUG.test(slug) || !name || !email.includes("@") || !adminName) {
    throw new Error('Usage: npm run platform:hospital -- <slug> "<Hospital name>" <admin-email> "<Admin name>" ["<City>"]');
  }
  if (await prisma.hospital.findUnique({ where: { slug } })) throw new Error(`A hospital already uses /h/${slug}.`);
  if (await prisma.user.findUnique({ where: { email } })) throw new Error(`${email} already has an account.`);

  const prefix = (name.split(/\s+/).map((w) => w[0]).join("").toUpperCase().replace(/[^A-Z]/g, "") + "HSP").slice(0, 3);
  const password = generatePassword();
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (tx) => {
    const h = await tx.hospital.create({ data: { slug, name } });
    await tx.facilitySettings.create({ data: { hospitalId: h.id, name, address: city, mrnPrefix: prefix, invoicePrefix: `${prefix}I`, receiptPrefix: `${prefix}R` } });
    const admin = await tx.user.create({ data: { hospitalId: h.id, email, name: adminName, role: "ADMIN", passwordHash, mustChangePassword: true } });
    await tx.auditLog.create({ data: { userId: null, hospitalId: h.id, action: "HOSPITAL_CREATED", entityType: "Hospital", entityId: h.id, details: { via: "cli", slug, adminId: admin.id } } });
  });

  const db = new URL(process.env.DATABASE_URL ?? "postgresql://x/unknown").pathname.slice(1);
  const file = writeCredentialsFile([{ email, name: `${adminName} (${name}, /h/${slug})`, role: "ADMIN", password }], db);
  console.log(`Opened ${name} at /h/${slug}; administrator ${email}. Temporary password written to ${file} (git-ignored).`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
