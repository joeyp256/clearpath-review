"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { COMPANY_TIME_ZONE, todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/db-errors";
import { CHANNELS, MAX_BODY, PRODUCT_TYPES } from "@/lib/domain";
import { RULES_VERSION, runRules } from "@/lib/rules";
import { getViewer } from "@/lib/viewer";

const SubmissionSchema = z
  .object({
    title: z.string().trim().min(1, "Add a title.").max(200, "Keep the title under 200 characters."),
    product_type: z.enum(PRODUCT_TYPES, "Choose a product."),
    channel: z.enum(CHANNELS, "Choose a channel."),
    partner_name: z.string().trim().max(200, "Keep the partner name under 200 characters."),
    launch_date: z.iso.date("Choose a launch date."),
    // Browsers submit textarea line breaks as CRLF; store LF so offsets match what the marketer saw.
    body: z
      .string()
      .transform((s) => s.replace(/\r\n?/g, "\n"))
      .pipe(
        z
          .string()
          .refine((s) => s.trim().length > 0, "Paste the copy to review.")
          .refine((s) => s.length <= MAX_BODY, `Copy is limited to ${MAX_BODY.toLocaleString()} characters.`),
      ),
  })
  .superRefine((v, ctx) => {
    if (v.channel === "affiliate" && !v.partner_name) {
      ctx.addIssue({ code: "custom", path: ["partner_name"], message: "Affiliate assets need the partner's name." });
    }
    if (v.launch_date < todayIn(COMPANY_TIME_ZONE)) {
      ctx.addIssue({ code: "custom", path: ["launch_date"], message: "The launch date can't be in the past." });
    }
  });

export type SubmissionField = keyof z.input<typeof SubmissionSchema>;

export type SubmitState = {
  error?: string;
  fieldErrors?: Partial<Record<SubmissionField, string>>;
};

export async function submitAsset(_prev: SubmitState, formData: FormData): Promise<SubmitState> {
  const viewer = await getViewer();
  if (viewer.role !== "marketer") {
    return { error: "Switch to the Marketer view to submit copy." };
  }

  const parsed = SubmissionSchema.safeParse({
    title: formData.get("title") ?? "",
    product_type: formData.get("product_type") ?? "",
    channel: formData.get("channel") ?? "",
    partner_name: formData.get("partner_name") ?? "",
    launch_date: formData.get("launch_date") ?? "",
    body: formData.get("body") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: SubmitState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as SubmissionField;
      fieldErrors[field] ??= issue.message;
    }
    return { fieldErrors };
  }

  const input = parsed.data;
  // The server's run is authoritative; the browser's live check is only a preview.
  const flags = runRules({ text: input.body, productType: input.product_type, channel: input.channel });

  const { data: assetId, error } = await db().rpc("submit_asset", {
    p_actor: viewer.id,
    p_title: input.title,
    p_product: input.product_type,
    p_channel: input.channel,
    p_partner: input.partner_name,
    p_launch_date: input.launch_date,
    p_body: input.body,
    p_flags: flags,
    p_rules_version: RULES_VERSION,
  });
  if (error) return { error: userMessage(error) };

  revalidatePath("/queue");
  revalidatePath("/my-submissions");
  redirect(`/assets/${assetId}?submitted=1`);
}
