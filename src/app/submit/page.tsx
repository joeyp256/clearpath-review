import { EmptyState, PageHeader } from "@/components/page-header";

export default function SubmitPage() {
  return (
    <>
      <PageHeader title="New submission" description="Your copy is checked against the compliance rules as you type." />
      <EmptyState>The submission form is coming next.</EmptyState>
    </>
  );
}
