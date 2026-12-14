import { EmptyState, PageHeader } from "@/components/page-header";

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Throughput and the rules that fire most." />
      <EmptyState>Metrics appear once assets have been reviewed.</EmptyState>
    </>
  );
}
