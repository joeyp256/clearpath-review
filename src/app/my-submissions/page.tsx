import { EmptyState, PageHeader } from "@/components/page-header";

export default function MySubmissionsPage() {
  return (
    <>
      <PageHeader title="My submissions" description="Everything you've submitted and where it stands." />
      <EmptyState>No submissions yet.</EmptyState>
    </>
  );
}
