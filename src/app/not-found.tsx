import Link from "next/link";
import { EmptyState, PageHeader, PageShell } from "@/components/page-header";

export default function NotFound() {
  return (
    <PageShell>
      <PageHeader title="Page not found" />
      <EmptyState>
        That page doesn&apos;t exist. <Link href="/" className="underline">Go to your home page</Link>.
      </EmptyState>
    </PageShell>
  );
}
