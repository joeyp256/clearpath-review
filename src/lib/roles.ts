export type Role = "marketer" | "reviewer";

export const ROLE_COOKIE = "cp_role";
export const DEFAULT_ROLE: Role = "reviewer";

export const ROLE_HOME: Record<Role, string> = {
  reviewer: "/queue",
  marketer: "/my-submissions",
};

export const ROLE_LABEL: Record<Role, string> = {
  reviewer: "Reviewer",
  marketer: "Marketer",
};

export function parseRole(value: string | undefined): Role {
  return value === "marketer" || value === "reviewer" ? value : DEFAULT_ROLE;
}
