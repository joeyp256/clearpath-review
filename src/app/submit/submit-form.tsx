"use client";

import { useActionState, useDeferredValue, useMemo, useState } from "react";
import { cn } from "cn";
import { RegulationChip, SeverityBadge, VerdictBadge } from "@/components/badges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CHANNELS, CHANNEL_LABEL, MAX_BODY, PRODUCT_LABEL, PRODUCT_TYPES, type Channel, type ProductType } from "@/lib/domain";
import { flagDisplay } from "@/lib/flag-display";
import { runRules, type RuleFlag } from "@/lib/rules";
import { tallyFlags, tallyLabel, verdictOf } from "@/lib/verdict";
import { submitAsset, type SubmissionField, type SubmitState } from "./actions";

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

/** Channels where a partner or creator posts the copy. Required for affiliate. */
const PARTNER_CHANNELS: Channel[] = ["affiliate", "social"];

export function SubmitForm({ today }: { today: string }) {
  const [state, formAction, pending] = useActionState<SubmitState, FormData>(submitAsset, {});
  // Controlled fields: they keep their values if the server returns an error,
  // and the copy drives the live check.
  const [title, setTitle] = useState("");
  const [product, setProduct] = useState<ProductType | "">("");
  const [channel, setChannel] = useState<Channel | "">("");
  const [partner, setPartner] = useState("");
  const [launchDate, setLaunchDate] = useState("");
  const [body, setBody] = useState("");

  const deferredBody = useDeferredValue(body);
  const flags = useMemo(
    () => (product && channel && deferredBody.trim() ? runRules({ text: deferredBody, productType: product, channel }) : null),
    [deferredBody, product, channel],
  );

  const showPartner = channel !== "" && PARTNER_CHANNELS.includes(channel);
  const errors = state.fieldErrors ?? {};
  const fieldProps = (name: SubmissionField) => ({
    name,
    id: name,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
  });

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5 rounded-xl border bg-card p-5">
        <Field label="Title" error={errors.title} name="title">
          <Input {...fieldProps("title")} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Holiday personal loan email" maxLength={200} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Product" error={errors.product_type} name="product_type">
            <select {...fieldProps("product_type")} className={selectClass} value={product} onChange={(e) => setProduct(e.target.value as ProductType)}>
              <option value="" disabled>
                Choose a product
              </option>
              {PRODUCT_TYPES.map((p) => (
                <option key={p} value={p}>
                  {PRODUCT_LABEL[p]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Channel" error={errors.channel} name="channel">
            <select {...fieldProps("channel")} className={selectClass} value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
              <option value="" disabled>
                Choose a channel
              </option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {CHANNEL_LABEL[c]}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {showPartner ? (
            <Field label={channel === "affiliate" ? "Partner" : "Creator or partner (optional)"} error={errors.partner_name} name="partner_name">
              <Input {...fieldProps("partner_name")} value={partner} onChange={(e) => setPartner(e.target.value)} placeholder={channel === "affiliate" ? "Mystery Machine Media" : "@handle"} maxLength={200} />
            </Field>
          ) : null}
          <Field label="Launch date" error={errors.launch_date} name="launch_date">
            <Input {...fieldProps("launch_date")} type="date" min={today} value={launchDate} onChange={(e) => setLaunchDate(e.target.value)} />
          </Field>
        </div>

        <Field label="Copy" error={errors.body} name="body">
          <Textarea
            {...fieldProps("body")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={MAX_BODY}
            rows={14}
            placeholder="Paste the full copy, including the fine print and disclosures."
            className="min-h-72 font-mono text-[13px] leading-relaxed"
          />
          <p className={cn("text-right text-xs tabular-nums", body.length > MAX_BODY * 0.9 ? "text-amber-700" : "text-muted-foreground")}>
            {body.length.toLocaleString()} / {MAX_BODY.toLocaleString()}
          </p>
        </Field>

        {state.error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-3">
          <p className="text-xs text-muted-foreground">Compliance sees the same flags you see here.</p>
          <Button type="submit" disabled={pending}>
            {pending ? "Submitting…" : "Submit for review"}
          </Button>
        </div>
      </div>

      <LiveCheck flags={flags} needsChoices={!product || !channel} stale={deferredBody !== body} />
    </form>
  );
}

function Field({ label, name, error, children }: { label: string; name: SubmissionField; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      {children}
      {error ? (
        <p id={`${name}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function LiveCheck({ flags, needsChoices, stale }: { flags: RuleFlag[] | null; needsChoices: boolean; stale: boolean }) {
  return (
    <aside className="h-fit space-y-4 rounded-xl border bg-card p-5 lg:sticky lg:top-6" aria-live="polite">
      <div>
        <h2 className="text-sm font-semibold">Compliance pre-check</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Runs the same rules compliance uses, as you type. Nothing is saved until you submit.</p>
      </div>
      {flags === null ? (
        <p className="rounded-lg bg-muted/60 px-3 py-6 text-center text-sm text-muted-foreground">
          {needsChoices ? "Choose a product and channel, then paste your copy." : "Paste your copy to check it."}
        </p>
      ) : (
        <LiveResults flags={flags} stale={stale} />
      )}
    </aside>
  );
}

function LiveResults({ flags, stale }: { flags: RuleFlag[]; stale: boolean }) {
  const tally = tallyFlags(flags.map((f) => ({ severity: f.severity, status: "open" as const })));
  const verdict = verdictOf(tally);
  const located = flags.filter((f) => f.start_offset !== null);
  const missing = flags.filter((f) => f.start_offset === null);

  return (
    <div className={cn("space-y-4 transition-opacity", stale && "opacity-60")}>
      <div className="flex items-center gap-2">
        <VerdictBadge verdict={verdict} />
        <span className="text-sm text-muted-foreground">{tallyLabel(tally)}</span>
      </div>
      <p className="text-sm">
        {flags.length === 0
          ? "No issues found. Compliance will still review it."
          : `${flags.length} ${flags.length === 1 ? "issue" : "issues"} found. Fix them now or submit anyway.`}
      </p>
      {located.length ? <LiveGroup title="In your copy" flags={located} /> : null}
      {missing.length ? <LiveGroup title="Missing disclosures" flags={missing} /> : null}
    </div>
  );
}

function LiveGroup({ title, flags }: { title: string; flags: RuleFlag[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="space-y-2">
        {flags.map((f) => {
          const display = flagDisplay(f.rule_id);
          return (
            <li key={`${f.rule_id}:${f.start_offset}`} className="space-y-1.5 rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <SeverityBadge severity={f.severity} />
                <span className="text-sm font-medium">{display.title}</span>
                <RegulationChip label={display.regulation} />
              </div>
              {f.matched_text ? <q className="block truncate text-xs text-muted-foreground">{f.matched_text}</q> : null}
              <p className="text-xs">
                <span className="font-medium">Fix: </span>
                {f.suggested_fix}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
