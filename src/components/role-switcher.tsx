import { setViewerRole } from "@/app/actions";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { cn } from "@/lib/utils";

const ROLES: Role[] = ["marketer", "reviewer"];

/** Demo-only: there's no auth, so this picks which seeded user you act as. */
export function RoleSwitcher({ role }: { role: Role }) {
  return (
    <form action={setViewerRole} className="grid grid-cols-2 rounded-md border bg-background p-0.5 text-xs" role="group" aria-label="View as">
      {ROLES.map((r) => (
        <button
          key={r}
          type="submit"
          name="role"
          value={r}
          aria-pressed={r === role}
          className={cn(
            "rounded px-2 py-1 font-medium transition-colors",
            r === role ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {ROLE_LABEL[r]}
        </button>
      ))}
    </form>
  );
}
