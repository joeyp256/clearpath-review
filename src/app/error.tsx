"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlertIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

/** Shown when a page fails to load, for example if the database is unreachable. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : null;

  return (
    <div className="mx-auto max-w-md space-y-4 rounded-xl border bg-card p-8 text-center">
      <TriangleAlertIcon className="mx-auto size-6 text-amber-600" aria-hidden />
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">This page didn&apos;t load</h1>
        <p className="text-sm text-muted-foreground">
          Something went wrong loading it. Work you already saved isn&apos;t affected.
        </p>
      </div>
      <div className="flex justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Go to your home page
        </Link>
      </div>
      {digest ? <p className="text-xs text-muted-foreground">Error reference: {digest}</p> : null}
    </div>
  );
}
