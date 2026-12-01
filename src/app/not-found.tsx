import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/back-button";
import { StatusPage } from "@/components/status-page";

export const metadata = { title: "Not found" };

/** Outside the staff app (sign-in, display, print, unknown addresses). */
export default function NotFound() {
  return (
    <StatusPage
      fullScreen
      sign="404"
      signNote="No way through"
      title="This page isn't available"
      actions={<>
        <BackButton />
        <Button asChild variant="primary"><Link href="/">Go to home</Link></Button>
      </>}
    >
      The address may be mistyped or out of date. Staff can sign in and search for the patient or record again.
    </StatusPage>
  );
}
