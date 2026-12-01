import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homeFor } from "@/lib/permissions";
import { PRODUCT } from "@/lib/hospitals";
import { LOGIN_BLUR } from "@/app/login/blur";
import { LoginScreen } from "./login-screen";


export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : homeFor(user.role));
  // The shared sign-in for every hospital on the platform; each hospital also has its own at /h/<slug>.
  return <LoginScreen facility={PRODUCT} address="One sign-in for every hospital on the platform. Your account opens your own hospital only." blur={LOGIN_BLUR} />;
}
