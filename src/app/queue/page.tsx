import { EmptyState, PageHeader } from "@/components/page-header";

export default function QueuePage() {
  return (
    <>
      <PageHeader title="Review queue" description="Assets waiting on compliance, open blockers first, then soonest launch." />
      <EmptyState>No assets yet.</EmptyState>
    </>
  );
}
