import { Suspense } from "react";
import { FormSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { EmptyState, PageHeader, PageShell } from "@/components/page-header";
import { companyToday } from "@/lib/today";
import { getViewerRole } from "@/lib/viewer";
import { SubmitForm } from "./submit-form";

async function SubmitContent() {
  const role = await getViewerRole();
  if (role !== "marketer") {
    return (
      <EmptyState>
        Submissions come from marketers. Switch to <strong>Marketer</strong> in the sidebar to try the submit flow, or go back to the{" "}
        <Link href="/queue" className="underline underline-offset-4">
          review queue
        </Link>
        .
      </EmptyState>
    );
  }
  return <SubmitForm today={await companyToday()} />;
}

export default function SubmitPage() {
  return (
    <PageShell>
      <PageHeader title="New submission" />
      <Suspense fallback={<FormSkeleton />}>
        <SubmitContent />
      </Suspense>
    </PageShell>
  );
}
