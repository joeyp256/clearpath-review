import { Suspense } from "react";
import { FormSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { EmptyState, PageHeader, PageShell } from "@/components/page-header";
import { companyToday } from "@/lib/today";
import { getViewer } from "@/lib/viewer";
import { SubmitForm } from "./submit-form";

async function SubmitContent() {
  const viewer = await getViewer();
  if (viewer.role !== "marketer") {
    return (
      <EmptyState>
        Submissions come from marketers. Sign in as Fred or Shaggy (marketing) to try the submit flow, or go back to the{" "}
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
