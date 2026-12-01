import "server-only";
import { cache } from "react";
import { prisma } from "./db";
import { tenant } from "./tenant";

/** Product name shown on the platform's own pages (sign-in, console, landing). */
export const PRODUCT = process.env.NEXT_PUBLIC_PRODUCT_NAME || "Wardline";

/** Slug rules for /h/<slug> links: lowercase letters, digits and single dashes. */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** An active hospital by its public slug, or null. Used by the public per-hospital pages. */
export const hospitalBySlug = cache(async (slug: string) => {
  if (!SLUG_RE.test(slug) || slug.length > 60) return null;
  const h = await tenant.platform(() => prisma.hospital.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, status: true } }));
  return h && h.status === "ACTIVE" ? h : null;
});
