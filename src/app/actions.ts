"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { HOME_COOKIE, USER_COOKIE, homeFor, type Role } from "@/lib/roles";

const COOKIE = { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 30 } as const;

/** Demo sign-in: picks a seeded person by email. Stands in for company SSO. */
export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const { data } = await db().from("users").select("email, role").eq("email", email).maybeSingle();
  if (!data) redirect("/login");
  const home = homeFor(data.role as Role);
  const store = await cookies();
  store.set(USER_COOKIE, data.email, COOKIE);
  store.set(HOME_COOKIE, home, COOKIE);
  redirect(home);
}

export async function signOut() {
  const store = await cookies();
  store.delete(USER_COOKIE);
  store.delete(HOME_COOKIE);
  redirect("/login");
}
