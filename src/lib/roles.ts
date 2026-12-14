export type Role = "marketer" | "reviewer";

/** The signed-in person (demo sign-in: their email, no password). */
export const USER_COOKIE = "cp_user";
/** Where "/" sends the signed-in person; lets the proxy redirect without a database call. */
export const HOME_COOKIE = "cp_home";

export const HOMES = ["/queue", "/submissions"] as const;

export function homeFor(role: Role): (typeof HOMES)[number] {
  return role === "reviewer" ? "/queue" : "/submissions";
}
