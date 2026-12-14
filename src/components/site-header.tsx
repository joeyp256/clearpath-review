import Link from "next/link";
import { Suspense } from "react";
import { getViewerRole } from "@/lib/viewer";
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
  const role = await getViewerRole();
  return (
    <>
      <NavLinks links={NAV[role]} />
      <div className="ml-auto">
        <RoleSwitcher role={role} />
      </div>
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-6">
        <Link href="/" className="font-semibold tracking-tight">
          ClearPath <span className="text-muted-foreground font-normal">Review</span>
        </Link>
        <Suspense fallback={<div className="ml-auto h-8 w-56" />}>
          <RoleAwareNav />
        </Suspense>
      </div>
    </header>
  );
}
