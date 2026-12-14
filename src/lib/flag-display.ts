/** Display details for a stored flag: from the rule catalog, or for LLM flags from their category. */
import { RULES_BY_ID } from "./rules";

export type FlagDisplay = {
  title: string;
  /** Short chip label, e.g. "Reg Z". */
  regulation: string;
  /** Fuller citation, when there is one. */
  reference: string | null;
};

export function flagDisplay(ruleId: string): FlagDisplay {
  const rule = RULES_BY_ID.get(ruleId);
  if (rule) return { title: rule.title, regulation: rule.regulation, reference: rule.reference };
  if (ruleId.startsWith("llm:")) {
    const category = ruleId.slice(4).replace(/[-_]+/g, " ").trim();
    const title = category ? category[0].toUpperCase() + category.slice(1) : "AI finding";
    return { title, regulation: "AI review", reference: null };
  }
  // A rule removed from the catalog after this flag was saved.
  return { title: ruleId, regulation: "Retired rule", reference: null };
}

/** A flag with no location is a missing disclosure ("Missing NMLS ID" → "NMLS ID"). */
export function missingLabel(ruleId: string): string {
  return flagDisplay(ruleId).title.replace(/^Missing\s+/i, "");
}
