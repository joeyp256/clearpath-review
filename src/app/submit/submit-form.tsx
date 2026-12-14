"use client";

import { useActionState, useState } from "react";
import { cn } from "cn";
import { LiveCheck, useLiveRules } from "@/components/live-check";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CHANNELS, CHANNEL_LABEL, MAX_BODY, PRODUCT_LABEL, PRODUCT_TYPES, type Channel, type ProductType } from "@/lib/domain";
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

  const { flags, stale } = useLiveRules(body, product, channel);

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

      <LiveCheck
        flags={flags}
        stale={stale}
        emptyText={!product || !channel ? "Choose a product and channel, then paste your copy." : "Paste your copy to check it."}
      />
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
