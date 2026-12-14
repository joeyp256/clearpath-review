import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { USER_COOKIE, type Role } from "./roles";

export type Viewer = { id: string; name: string; title: string; email: string; role: Role; isLead: boolean };

/**
 * The signed-in person. Demo sign-in: the cookie holds a seeded user's email,
 * with no password. Anyone not signed in (or whose user no longer exists) is
 * sent to /login.
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const email = (await cookies()).get(USER_COOKIE)?.value;
  if (!email) redirect("/login");
  const { data, error } = await db()
    .from("users")
    .select("id, name, title, email, role, is_lead")
    .eq("email", email)
    .maybeSingle();
  if (error) throw new Error(`Could not load the signed-in user: ${error.message}`);
  if (!data) redirect("/login");
  return { id: data.id, name: data.name, title: data.title, email: data.email, role: data.role as Role, isLead: data.is_lead };
});
