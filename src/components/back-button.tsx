"use client";

import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Returns to the previous page when there is one; otherwise goes home. */
export function BackButton({ label = "Go back" }: { label?: string }) {
  return (
    <Button
      variant="secondary"
      onClick={() => {
        if (window.history.length > 1) window.history.back();
        else window.location.assign("/");
      }}
    >
      <ArrowLeft /> {label}
    </Button>
  );
}
