import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ChangePasswordForm } from "./form";

export const metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <main className="grid min-h-dvh place-items-center bg-paper-100 px-4 py-10">
      <div className="w-full max-w-[440px] rounded-2xl border border-line bg-paper-50 p-6 shadow-[0_24px_64px_-28px_rgba(8,18,33,0.4)] sm:p-8">
        <p className="text-sm font-semibold text-teal-700">{user.mustChangePassword ? "First sign-in" : "Account security"}</p>
        <h1 className="mt-1 font-display text-[38px] leading-none text-ink-900">Choose your password</h1>
        <p className="mt-3 text-[15px] text-ink-500">
          {user.mustChangePassword
            ? <>Signed in as <b className="text-ink-700">{user.email}</b> with a temporary password. Pick one only you know before you continue.</>
            : <>Signed in as <b className="text-ink-700">{user.email}</b>. Other devices will be signed out.</>}
        </p>
        <ChangePasswordForm email={user.email} />
      </div>
    </main>
  );
}
