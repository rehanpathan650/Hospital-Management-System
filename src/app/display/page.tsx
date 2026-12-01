import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Waiting room" };

/** Old single-hospital address: send signed-in staff to their hospital's board. */
export default async function DisplayPage() {
  const user = await getCurrentUser();
  redirect(user?.hospitalSlug ? `/h/${user.hospitalSlug}/display` : "/login");
}
