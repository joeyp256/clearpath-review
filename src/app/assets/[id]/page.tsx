import { Suspense } from "react";
import { EmptyState, PageHeader } from "@/components/page-header";

async function AssetWorkspace({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EmptyState>Asset {id} not found.</EmptyState>;
}

export default function AssetPage({ params }: PageProps<"/assets/[id]">) {
  return (
    <>
      <PageHeader title="Review workspace" />
      <Suspense fallback={<EmptyState>Loading…</EmptyState>}>
        <AssetWorkspace params={params} />
      </Suspense>
    </>
  );
}
