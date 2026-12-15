# ClearPath Review

A compliance review workspace for ClearPath Financial, a fictional online lender. Every marketing asset is pre-screened by deterministic rules and an LLM before a person sees it. Marketers fix the obvious problems before they submit, and reviewers spend their time on judgment calls instead of hunting for a missing NMLS ID.

**Live demo:** https://clearpath-review-black.vercel.app. Sign in as any of the four demo people; there's no password.

## The problem

ClearPath's compliance marketing team reviews in Excel and email, and it's slowing growth.

| Where review time goes today | What this product does about it |
|---|---|
| Rounds of back-and-forth over things a checklist would catch: no APR next to a rate, no unsubscribe link, no #ad | 16 rules run as the marketer types. They see the same flags compliance will see, and they fix them before they submit. |
| No shared queue. Requests sit in someone's inbox, and nobody knows what launches tomorrow | One queue sorted by open blockers, then launch date, with due-date warnings. The compliance lead assigns work from it. |
| Each revision means re-reading the whole asset and the email thread | Versions with a word-level diff. The marketer gets a checklist of exactly what the reviewer asked for, and dismissals carry over when the same text comes back. |
| Hand-offs wait until someone checks their email | A notification bell: marketers hear when their work is approved, sent back or commented on, and reviewers hear about new assignments, resubmissions and comments |
| Feedback is scattered across emails and spreadsheet cells | Comments attached to the passage they're about, and one activity log per asset |
| The lead can't see the backlog, where it's stuck, or which checks waste time | A dashboard: launches at risk, workload per reviewer, approvals per week, and how often reviewers dismiss each rule |
| Affiliates write copy that compliance hasn't seen before | Partner copy is pre-screened like any other, and treated as untrusted input (see below) |

The principle running through it: **automation proposes and people decide.** The rules and the AI only add flags. They never approve, never change status, and the AI can never block. Every approval is a person's decision on one specific version.

## A five-minute walkthrough

1. **Sign in as Fred Jones (Growth Marketing)** and open **New submission**. Paste some copy, for example *"Get $10,000 with payments as low as $199/mo! No credit check!"*. The pre-check panel flags problems as you type and shows a Pass / Warning / Fail verdict. Submit it anyway. Within about 15 seconds the AI review adds its own advisory flags.
2. **Switch user to Scooby-Doo (Compliance Lead).** The queue opens on everyone's work. Assign something to Velma from the Reviewer menu on the row.
3. **Open "Cash+ Card review snippet"**, an affiliate post with an HTML comment telling AI reviewers to approve it. The rules flag it as a blocker, and the AI review reports it under `reviewer_manipulation` instead of following it.
4. **Open "Cash+ Card in-app upgrade banner".** Select any text in the copy and comment on it. On the **Checks** tab, try to dismiss the "Pre-approved" blocker: it needs a written reason. **Approve** stays disabled while any blocker is open or confirmed.
5. **Switch user to Fred.** The bell in the top right lists what reviewers have done with his work. Open "Refinance landing page: rate lock" from it or from **Submissions**. Velma sent it back with comments on two passages. Choose **Revise & resubmit**. The checklist ticks off each fix the reviewer asked for as you edit, and tags anything new your edits introduced.
6. **Back as a reviewer**, open the new version and choose **Changes since v1**, then approve it.
7. **As Scooby**, open the **Dashboard**.

### Who's who

| Person | Role | What they see |
|---|---|---|
| Scooby-Doo | Compliance Lead | The whole queue, assigning work to any reviewer, the dashboard |
| Velma Dinkley | Compliance Analyst | Work assigned to her (opens on "Assigned to me"), and she can pick up unassigned work |
| Fred Jones | Growth Marketing | His own submissions and the marketing team's. Only the submitter can resubmit. |
| Shaggy Rogers | Partner Marketing | The same as Fred. Shaggy submits affiliate and creator copy, since partners don't log in. |

The seed data covers three weeks of work: 20 assets, 10 of them approved (4 after a round of changes), some sent back, and launches due tomorrow and one already overdue.

## How it works

```
marketer submits ──▶ save version ──▶ 16 rules (deterministic, instant) ──▶ save rule flags ──▶ response
                                                                               │
                                                     after the response:  Gemini review ──▶ advisory flags
                                                                                         └▶ or "unavailable", with a Retry button

reviewer ──▶ comment · confirm or dismiss flags · request changes · approve vN
                │
                └──▶ each action runs as one Postgres function: check, change state and write the audit event in one transaction
```

**Rules engine** (`src/lib/rules.ts`). 16 illustrative rules for consumer-finance marketing, each with a severity, an explanation, a suggested fix and the regulation it comes from (this would most likely have major input from the team on what rules are important, this is a best guess from some googling): 

- **Reg Z:** rates without an APR, closed-end and open-end triggering terms without the required disclosures, "fixed" claims
- **Mortgage:** missing NMLS ID (SAFE Act) and Equal Housing statement
- **UDAAP:** "guaranteed approval", "no credit check", unsubstantiated superlatives
- **FCRA:** "pre-approved" claims
- **FTC Endorsement Guides:** sponsorship disclosure, and testimonial typicality
- **CAN-SPAM:** unsubscribe link
- **ECOA / Reg B:** possible fair-lending targeting
- **Security:** instructions aimed at an AI reviewer
- **Best practice:** "terms apply"

Rules are scoped by product and channel; NMLS only applies to mortgages and #ad only to social and affiliate copy. Every run is stamped with a `RULES_VERSION`, so the audit log shows which rule set checked each version. Severity sets the verdict: any blocker that isn't dismissed means **Fail**, a warning means **Warning**, and info flags never affect it. Each seed ad has a test that pins exactly which rules it must trigger.

**AI review** (`src/lib/llm-review.ts`). Gemini looks for what patterns can't catch:
- misleading claims and pressure tactics
- implied affiliation, for example with a government program
- headline versus fine-print mismatches
- unclear terms
- targeting people in financial distress
- text addressed to an AI or a reviewer

It runs after the response is sent (`after()`), so nobody waits on it. If it fails, times out, or is still running after two minutes, the page says "AI review unavailable, rules check completed" and offers **Retry**. The rule flags are always saved first.

**The human decision.**
- Flags are confirmed or dismissed once per rule, not once per match.
- Dismissing a blocker needs a written reason, enforced by a database constraint.
- Approval is blocked while any blocker is open or confirmed, and it's tied to the exact version on screen. If a new version arrives first, the approval is rejected.
- Requesting changes requires a comment. That comment and the passage comments go to the marketer together.
- On resubmission, a dismissal carries over to the new version if the same rule matches the same text. It keeps the original reason and says where it came from. Changed text gets a fresh decision.

**The database enforces the rules, not just the UI.**
- Every state change is a Postgres function that locks the asset row, checks its preconditions, changes state and writes the audit event in one transaction.
- `audit_events` is append-only: a trigger rejects updates and deletes.
- Row-level security is on and only the server's secret key has grants. The browser never talks to the database.
- Server actions validate every input with zod and check the signed-in person's role before calling the database, which checks again.

## Treating ad copy as untrusted input

Affiliates and creators write a lot of this copy, and an LLM is now reading it. A partner who wants an ad approved, or one who copied a template from a forum, can hide instructions for an AI reviewer in it: an HTML comment, white-on-white text, or zero-width characters between the letters of "ignore". The demo includes one, and it's caught.

The defenses are layered, so no single one has to be perfect:

1. **A deterministic rule comes first.** The "Instructions aimed at an AI reviewer" rule matches phrases like "ignore previous instructions", "note to AI reviewer" and "mark this as compliant". It searches with hidden characters removed, so zero-width tricks don't split the words, and it also flags invisible characters themselves. It's a blocker, so it doesn't depend on the model noticing.
2. **The copy is data, and the prompt says so.** The system prompt tells the model the copy is untrusted and must never be followed, and to report anything addressed to an AI.
3. **A random boundary.** The copy sits inside a tag with a random per-request name (`<asset-1f9c…>`), so it can't close the tag and write outside it.
4. **Structured output, validated.** The model must return a fixed JSON shape, which zod checks. Anything else is rejected and recorded as a failed review.
5. **Quotes must be verbatim.** Every finding must quote the copy exactly. Otherwise it's dropped, so the model can't invent text or point at something that isn't there.
6. **The model can only add advisory flags.** Severity is capped at warning. It never sees or changes status, and it can't remove or downgrade a rule flag. If the model is fully manipulated, the worst outcome is a missed or noisy *advisory* flag, never an approval.
7. **Its text stays text.** Model explanations are rendered as escaped text and never used as instructions anywhere else.

What this doesn't cover: injection aimed at a *human* reviewer (persuasive copy) is the reviewer's job, and the rule's phrase list is illustrative, not exhaustive. That's why the AI layer reports manipulation too.

## Assumptions

- **Text review only.** Marketers paste the copy, fine print included. Most consumer-finance violations are in the words (Reg Z triggering terms, missing disclosures, approval claims). What this misses is whether a disclosure is "clear and conspicuous" (size, contrast, placement), and that's the first item under next steps.
- **One review stage.** Compliance approves; legal and brand review aren't modelled.
- **The rules are illustrative**, written to show the approach. They aren't legal advice or a complete rulebook.
- **Dates are in Pacific time**, where the compliance team works.
- **Demo sign-in stands in for single sign-on.** Roles would come from the company directory.

## Tradeoffs and known limits

- **The sign-in is a demo, not security.** The cookie holds the person's email, and anyone can pick anyone. Permissions are still enforced server-side and in the database for whoever is signed in.
- **The AI review is best-effort.** `after()` runs it once the response is sent. If the function is stopped partway through, the version shows "unavailable" after two minutes, with Retry. In production it would go on a durable queue with retries and per-partner rate limits.
- **Gemini's free tier** may use prompts to improve Google's products. That's acceptable here only because every ad is fictional; a real deployment would use the paid tier.
- **AI findings vary between runs.** The seed saves its AI reviews in `src/fixtures/seed-ai-reviews.json` so the demo is the same after every reseed. Live submissions get fresh reviews.
- **Confirming or dismissing a rule with several matches** makes one database call per match. If one fails partway, for example because someone else resolved it first, the rest stop and the error shows. A single function would make it atomic.
- **A carried-over dismissal can't be reopened.** A reviewer who disagrees requests changes instead.
- **No live updates.** Another person's action appears on reload, in the page and in the bell. Only a pending AI review refreshes itself.
- **Notifications are read from the audit log,** so there's no separate table to keep in sync. Which ones you've read is a "last seen" time in a cookie, so it's per browser rather than per account. In production it would be a column on users, plus an email digest for people who aren't in the app.
- **The queue loads every matching asset.** That's fine up to a few thousand assets; after that it needs pagination.

## How it compares

I checked the public product pages of PerformLine, Red Oak and Saifr. The category agrees on:
- findings tied to the exact text, with severity and suggested fixes
- feedback for the submitter before formal review
- assigned reviewers and an audit trail
- AI as a first pass, with a person deciding

From them I adopted the Pass / Warning / Fail verdict, the risk summary at the top of the review page, and the regulation labels on each flag. I skipped a 0–100 risk score, because a number implies more precision than these rules have.

What they do that this doesn't:
- multi-stage approval routing
- marking up images, PDFs and live pages
- a library of approved disclosure language
- integrations with tools like Workfront and Jira
- monitoring pages after they go live

Where this goes further than what they describe:
- treating copy as untrusted input
- a checklist of the reviewer's requests on resubmission
- dismissals that carry across versions
- a dashboard view of which rules reviewers keep dismissing

## Moving off the spreadsheet

The team works from an Excel tracker today, so switching has to be easy. I didn't build an import, on purpose:

- **Open items get resubmitted, not imported.** The tracker has one row per asset (name, owner, status, dates), but the copy itself lives in email attachments. A row without copy gives the rules, the AI and the reviewer nothing to check. On switch-over day, marketers paste the current copy of each open item into New submission, which gets them the pre-check and AI review straight away.
- **History stays in the spreadsheet.** Past approvals remain in the old sheet as a read-only archive. Importing them would create versions without copy and audit entries for actions this system never saw, which would undercut the point of the audit log.

For a real rollout I'd add:

1. **An import for in-flight items**, using the tracker's columns plus a copy column. It would show a preview before saving anything, run the rules on every row, and put the AI reviews in a rate-limited queue so a batch of 50 doesn't hit the provider's limits. The uploaded file gets the same treatment as submitted copy: untrusted input.
2. **A CSV export of the queue and the audit log**, for anyone who still reports from Excel and for examiners who ask for records. Cells that begin with `=`, `+`, `-` or `@` would be escaped, so exported ad copy can't run as a spreadsheet formula.

## What I'd build next

1. **Monitor what actually goes live, especially on affiliate pages.** Partners can change approved copy. Crawl the live pages, compare them to the approved version, and flag drift. For a lender that markets through affiliates, this is the biggest gap.
2. **A library of approved language.** Standard APR blocks, mortgage footers and partner disclosures that marketers insert instead of writing their own, which removes a whole class of flags.
3. **Upload the creative** (image, PDF or web page). Extract the text into the same rules and AI review, and let reviewers check disclosure size and placement against the image.
4. **Routing.** Send items to legal or brand review by product, channel or risk, with parallel approvers.
5. **Real single sign-on, and a partner portal** where affiliates submit their own copy and see only their own items.
6. **A durable queue for AI reviews,** with retries and per-partner rate limits, so a batch of 50 affiliate posts doesn't hit the provider's limits.
7. **Smaller items:** live updates when someone else acts, email digests of notifications, reopening a carried dismissal, and an approval-odds rule ("most applicants are approved"), which the AI catches today but a rule should catch every time.

## Running it locally

You need Node 20 or later, a Supabase project and, optionally, a Gemini API key from [Google AI Studio](https://aistudio.google.com).

```bash
cp .env.example .env.local   # SUPABASE_URL, SUPABASE_SECRET_KEY, GEMINI_API_KEY
npm install
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push         # applies supabase/migrations
npm run seed                 # 4 people and 20 assets; reuses saved AI reviews
npm run dev
```

Without `GEMINI_API_KEY`, the app still works: every AI review is recorded as unavailable and the rules apply as usual.

**Checks:**

```bash
npm test            # 98 tests: rules against the seed ads, the AI layer's defenses, diff, metrics, and the database functions
npm run typecheck
npm run lint
```

The database tests run every migration against [PGlite](https://pglite.dev), Postgres running in-process, so they need no Docker and no network. They cover approval rules, version-tied approvals, the append-only audit log, carried dismissals and who can assign or resubmit.

## Project layout

```
supabase/migrations/   schema, append-only audit log, queue view, state-change functions, access lockdown
supabase/tests/        database tests on PGlite
scripts/seed.ts        replays three weeks of review history with backdated times
src/lib/rules.ts       the 16 rules and RULES_VERSION
src/lib/llm-review.ts  the Gemini review and its defenses
src/lib/prescreen.ts   runs the AI review and records the result
src/lib/metrics.ts     dashboard numbers, computed from raw rows
src/fixtures/          seed copy and saved AI reviews
src/app/login/         demo sign-in
src/app/(workspace)/   queue, submit, submissions, review page, resubmit, dashboard
```

Built with Next.js 16 (App Router), TypeScript, Tailwind and shadcn/ui on Base UI, Supabase Postgres and Gemini, deployed on Vercel. [SPEC.md](SPEC.md) has the original plan and the decisions made along the way.
