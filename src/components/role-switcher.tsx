import { setViewerRole } from "@/app/actions";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { cn } from "@/lib/utils";

const ROLES: Role[] = ["marketer", "reviewer"];

export function RoleSwitcher({ role }: { role: Role }) {
  return (
    <form action={setViewerRole} className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Viewing as</span>
      <div className="flex rounded-lg border p-0.5" role="group" aria-label="Viewing as">
        {ROLES.map((r) => (
          <button
            key={r}
            type="submit"
            name="role"
            value={r}
            aria-pressed={r === role}
            className={cn(
              "rounded-md px-2.5 py-1 font-medium transition-colors",
              r === role
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {ROLE_LABEL[r]}
          </button>
        ))}
      </div>
    </form>
  );
}
