/** Enum values shared by the database (see the schema migration) and the app. */

export const PRODUCT_TYPES = ["personal_loan", "credit_card", "mortgage"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const CHANNELS = ["email", "social", "landing_page", "display", "affiliate"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Matches the asset_versions.body length check in the schema. */
export const MAX_BODY = 5000;

export type Severity = "blocker" | "warning" | "info";
export type FlagStatus = "open" | "accepted" | "dismissed";
export type AssetStatus = "submitted" | "in_review" | "changes_requested" | "approved";

export const PRODUCT_LABEL: Record<ProductType, string> = {
  personal_loan: "Personal loan",
  credit_card: "Credit card",
  mortgage: "Mortgage",
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  email: "Email",
  social: "Social",
  landing_page: "Landing page",
  display: "Display",
  affiliate: "Affiliate",
};
