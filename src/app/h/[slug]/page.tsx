import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homeFor } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { tenant } from "@/lib/tenant";
import { hospitalBySlug, PRODUCT } from "@/lib/hospitals";
import { LOGIN_BLUR } from "@/app/login/blur";
import { LoginScreen } from "@/app/login/login-screen";


export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const h = await hospitalBySlug((await params).slug);
  return { title: h ? `Sign in · ${h.name}` : "Sign in" };
}

/** A hospital's own sign-in page: /h/<slug>. Staff bookmark this; it carries the hospital's name. */
export default async function HospitalSignIn({ params }: { params: Promise<{ slug: string }> }) {
  const hospital = await hospitalBySlug((await params).slug);
  if (!hospital) notFound();
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : homeFor(user.role));
  const settings = await tenant.run(hospital.id, () => prisma.facilitySettings.findFirst({ select: { name: true, address: true } }));
  return <LoginScreen hospital facility={settings?.name ?? hospital.name} address={settings?.address ?? ""} blur={LOGIN_BLUR} product={PRODUCT} />;
}
