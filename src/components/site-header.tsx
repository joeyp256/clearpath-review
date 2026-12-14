import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/viewer";
import type { Role } from "@/lib/roles";
import { RoleSwitcher } from "./role-switcher";
import { NavLinks } from "./nav-links";

const NAV: Record<Role, { href: string; label: string }[]> = {
  reviewer: [
    { href: "/queue", label: "Review queue" },
    { href: "/dashboard", label: "Dashboard" },
  ],
  marketer: [
    { href: "/my-submissions", label: "My submissions" },
    { href: "/submit", label: "New submission" },
  ],
};

async function RoleAwareNav() {
  const viewer = await getViewer();
  return (
    <>
      <NavLinks links={NAV[viewer.role]} />
      <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
        <RoleSwitcher role={viewer.role} />
        <span className="hidden text-sm sm:inline">
          {viewer.name}
          <span className="text-muted-foreground"> · {viewer.title}</span>
        </span>
      </div>
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-2">
        <Link href="/" className="font-semibold tracking-tight">
          ClearPath <span className="text-muted-foreground font-normal">Review</span>
        </Link>
        <Suspense fallback={<div className="ml-auto h-8 w-72" />}>
          <RoleAwareNav />
        </Suspense>
      </div>
    </header>
  );
}
