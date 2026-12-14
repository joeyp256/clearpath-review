import { Suspense } from "react";
import { cookies } from "next/headers";
import { signIn } from "@/app/actions";
import { db } from "@/lib/db";
import { USER_COOKIE } from "@/lib/roles";

type Person = { name: string; title: string; email: string; role: "marketer" | "reviewer"; is_lead: boolean };

/** What each kind of person sees once signed in. */
function viewFor(p: Person): string {
  if (p.role === "marketer") return "Submits copy and fixes what compliance sends back. Sees their own work and the marketing team's.";
  if (p.is_lead) return "Sees everything waiting on compliance, assigns work to the team and has the dashboard.";
  return "Opens on the work assigned to them and can pick up anything unassigned.";
}

function initials(name: string) {
  return name
    .split(/[\s-]+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

async function People() {
  const [{ data, error }, store] = await Promise.all([
    db().from("users").select("name, title, email, role, is_lead").order("role").order("is_lead", { ascending: false }).order("name"),
    cookies(),
  ]);
  if (error) throw new Error(`Could not load people: ${error.message}`);
  const people = data as Person[];
  const current = store.get(USER_COOKIE)?.value;
  if (people.length === 0) {
    return <p className="text-sm text-muted-foreground">No people yet. Run `npm run seed`.</p>;
  }

  const groups = [
    { label: "Compliance", people: people.filter((p) => p.role === "reviewer") },
    { label: "Marketing", people: people.filter((p) => p.role === "marketer") },
  ];
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.label}>
          <h2 className="mb-1.5 text-xs font-medium text-muted-foreground">{g.label}</h2>
          <ul className="divide-y rounded-lg border">
            {g.people.map((p) => (
              <li key={p.email}>
                <form action={signIn}>
                  <input type="hidden" name="email" value={p.email} />
                  <button
                    type="submit"
                    className="flex w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                  >
                    <span
                      aria-hidden
                      className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium"
                    >
                      {initials(p.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-medium">{p.name}</span>
                        <span className="text-xs text-muted-foreground">{p.title}</span>
                        {p.email === current ? <span className="text-xs text-muted-foreground">· signed in</span> : null}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{viewFor(p)}</span>
                    </span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-muted/40 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="text-lg font-semibold tracking-tight">
            ClearPath <span className="font-normal text-muted-foreground">Review</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Marketing compliance review for ClearPath Financial</p>
        </div>
        <div className="rounded-xl border bg-background p-5 shadow-sm">
          <h1 className="font-medium">Sign in as</h1>
          <p className="mb-4 mt-1 text-xs text-muted-foreground">
            Demo accounts, no password. In production this is company single sign-on, with roles from the directory.
          </p>
          <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-muted" aria-label="Loading people" />}>
            <People />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
