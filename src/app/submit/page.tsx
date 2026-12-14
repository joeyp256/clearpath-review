import { Suspense } from "react";
import { FormSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { companyToday } from "@/lib/today";
import { getViewerRole } from "@/lib/viewer";
import { SubmitForm } from "./submit-form";

async function SubmitContent() {
  const role = await getViewerRole();
  if (role !== "marketer") {
    return (
      <EmptyState>
        Submissions come from marketers. Switch to <strong>Marketer</strong> in the header to try the submit flow, or go back to the{" "}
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
    <>
      <PageHeader title="New submission" description="Your copy is checked against the compliance rules as you type, so you can fix issues before review." />
      <Suspense fallback={<FormSkeleton />}>
        <SubmitContent />
      </Suspense>
    </>
  );
}
