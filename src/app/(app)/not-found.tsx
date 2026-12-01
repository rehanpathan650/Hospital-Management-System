import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/back-button";
import { StatusPage } from "@/components/status-page";

/** Also shown when a record exists but the signed-in role may not see it, so existence is never revealed. */
export default function AppNotFound() {
  return (
    <StatusPage
      sign="404"
      signNote="No way through"
      title="This page isn't available"
      actions={<>
        <BackButton />
        <Button asChild variant="secondary"><Link href="/patients"><Search /> Search patients</Link></Button>
        <Button asChild variant="primary"><Link href="/">Go to home</Link></Button>
      </>}
    >
      The link may be out of date, or this record isn&apos;t available to your role. If you followed a link from a colleague, ask them to check it, or search for the patient again.
    </StatusPage>
  );
}
