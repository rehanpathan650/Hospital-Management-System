import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homeFor } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  const settings = await prisma.hotelSettings.findUnique({ where: { id: 1 } });
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid size-11 place-items-center rounded-full border border-brass-300 font-serif text-lg text-brass-700">B</div>
          <h1 className="font-serif text-3xl text-ink-900">{settings?.name ?? "The Banyan House"}</h1>
          <p className="mt-1 text-sm text-ink-500">Staff sign-in</p>
        </div>
        <div className="rounded-lg border border-line bg-ivory-50 p-6 shadow-[var(--shadow-panel)]">
          <LoginForm />
        </div>
        {process.env.NODE_ENV !== "production" && (
          <div className="mt-6 rounded-md border border-dashed border-line-strong p-3 text-xs text-ink-500">
            <p className="mb-1 font-medium text-ink-700">Demo accounts (password: <span className="font-mono">banyan123</span>)</p>
            <ul className="space-y-0.5 font-mono">
              <li>manager@banyan.test — Manager</li>
              <li>desk@banyan.test — Front desk</li>
              <li>housekeeping@banyan.test — Housekeeping</li>
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
