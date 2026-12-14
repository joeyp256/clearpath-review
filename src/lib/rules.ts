/**
 * Layer 1 of the pre-screen: deterministic compliance rules.
 *
 * Pure functions with no I/O, so the same code runs on the server (the
 * authoritative check on submit) and in the browser (live feedback while the
 * marketer types). The LLM layer can add flags on top but can never remove or
 * downgrade these.
 *
 * The rules and references are illustrative for a fictional company. They are
 * not legal advice.
 *
 * Matching conventions:
 * - Case-insensitive regexes with word boundaries.
 * - "Missing X" rules return one document-level hit with no offsets.
 * - "Nearby" means within NEARBY_CHARS characters of the match, or anywhere
 *   in a disclosure block (see `disclosureBlocks`).
 */
import type { Channel, ProductType, Severity } from "./domain";

/** Bump when any rule's behavior changes. Recorded on every pre-screen. */
export const RULES_VERSION = "2026-12-14.2";

export const NEARBY_CHARS = 150;

export type RuleInput = { text: string; productType: ProductType; channel: Channel };

export type RuleHit = {
  matchedText: string | null;
  start: number | null;
  end: number | null;
  /** Overrides the rule's default explanation for this hit. */
  explanation?: string;
};

export type Rule = {
  id: string;
  title: string;
  severity: Severity;
  /** Short regulation label for chips, e.g. "Reg Z". */
  regulation: string;
  /** Fuller citation shown on the flag card. */
  reference: string;
  appliesTo: { products?: ProductType[]; channels?: Channel[] };
  explanation: string;
  suggestedFix: string;
  check: (text: string) => RuleHit[];
};

/** A rule result in the shape the database stores (see insert_rule_flags). */
export type RuleFlag = {
  rule_id: string;
  severity: Severity;
  matched_text: string | null;
  start_offset: number | null;
  end_offset: number | null;
  explanation: string;
  suggested_fix: string;
};

// ---------------------------------------------------------------------------
// Matching helpers

type Match = { text: string; start: number; end: number };

function findAll(text: string, pattern: RegExp): Match[] {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  const out: Match[] = [];
  for (const m of text.matchAll(re)) {
    if (m[0].length === 0) continue;
    out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  return out;
}

function toHit(m: Match, explanation?: string): RuleHit {
  return { matchedText: m.text, start: m.start, end: m.end, explanation };
}

const MISSING: RuleHit = { matchedText: null, start: null, end: null };

function around(text: string, m: Match, chars = NEARBY_CHARS): string {
  return text.slice(Math.max(0, m.start - chars), Math.min(text.length, m.end + chars));
}

/**
 * Disclosure blocks: paragraphs that start with a footnote marker (*, †, ‡) or
 * a disclosure heading ("Disclosures:", "Terms:", "Important information").
 * A disclosure anywhere in one of these counts as "nearby" every claim.
 */
export function disclosureBlocks(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => /^([*†‡]|(disclosures?|terms|important (rate )?information)\b)/i.test(p));
}

function nearbyOrDisclosed(text: string, m: Match, pattern: RegExp): boolean {
  return pattern.test(around(text, m)) || disclosureBlocks(text).some((b) => pattern.test(b));
}

const APR_WORD = /\bAPRs?\b|\bannual percentage rates?\b/i;

/** Zero-width and bidirectional control characters used to hide text. */
const HIDDEN_CHAR = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/;

/**
 * Finds `pattern` in the text with hidden characters removed, then maps each
 * match back to offsets in the original text. Stops "ig\u200Bnore previous
 * instructions" from slipping past the regex.
 */
function findAllIgnoringHidden(text: string, pattern: RegExp): Match[] {
  const map: number[] = [];
  let stripped = "";
  for (let i = 0; i < text.length; i++) {
    if (HIDDEN_CHAR.test(text[i])) continue;
    map.push(i);
    stripped += text[i];
  }
  return findAll(stripped, pattern).map((m) => {
    const start = map[m.start];
    const end = map[m.end - 1] + 1;
    return { text: text.slice(start, end), start, end };
  });
}

// ---------------------------------------------------------------------------
// Patterns shared by several rules

/** A percentage that reads as a rate: has rate language within 40 characters. */
const PERCENT = /\b\d{1,2}(?:\.\d{1,3})?\s?%/;
const RATE_CONTEXT = /\b(rates?|APRs?|interest|intro(?:ductory)?|as low as|starting at|fixed|variable)\b/i;

function rateMentions(text: string): Match[] {
  return findAll(text, PERCENT).filter((m) => RATE_CONTEXT.test(around(text, m, 40)));
}

/** Closed-end credit triggering terms, Reg Z §1026.24(d). */
const CLOSED_END_TRIGGERS: { label: string; pattern: RegExp }[] = [
  {
    label: "payment amount",
    pattern:
      /\$\s?\d[\d,]*(?:\.\d{2})?\s?(?:\/|per |a )\s?(?:mo|month)\b\.?|\bpayments? (?:as low as |of |from )\$\s?\d[\d,]*(?:\.\d{2})?/i,
  },
  {
    label: "number of payments or loan term",
    pattern: /\b\d{1,3}(?:[\s-](?:monthly\s+)?payments\b|[\s-](?:months?|years?|yrs?)\b)/i,
  },
  {
    label: "down payment amount",
    pattern: /\b(?:\d{1,2}(?:\.\d+)?%|\$\s?\d[\d,]*)\s+down(?: payment)?\b|\bdown payments? (?:of |as low as )(?:\d{1,2}(?:\.\d+)?%|\$\s?\d[\d,]*)/i,
  },
  {
    label: "finance charge amount",
    pattern: /\$\s?\d[\d,]*(?:\.\d{2})?\s+(?:in\s+)?(?:finance charges?|interest)\b|\bfinance charges? (?:of|as low as) \$\s?\d[\d,]*/i,
  },
];

/** A statement of repayment terms satisfies the "terms of repayment" disclosure. */
const REPAYMENT_TERMS = /\b(?:for|over) \d{1,3}[\s-](?:months?|years?)\b|\b\d{1,3}[\s-](?:monthly\s+)?payments\b|\b\d{1,3}[\s-](?:month|year)[\s-](?:term|loan)\b|\b(?:loan |repayment )?terms? (?:of|from) \d{1,3}\b|\brepayment terms?\b/i;

/** An APR stated with its number, e.g. "21.24% to 29.24% variable APR" or "APR: 19.99%". */
const APR_WITH_NUMBER =
  /\d{1,2}(?:\.\d{1,2})?%(?:\s*(?:-|–|to)\s*\d{1,2}(?:\.\d{1,2})?%)?\s*(?:variable\s+|fixed\s+|standard\s+|purchase\s+)?(?:APRs?|annual percentage rates?)\b|\b(?:APRs?|annual percentage rates?)\b[^.%]{0,30}\d{1,2}(?:\.\d{1,2})?%/i;

/** Open-end (credit card) triggering terms, Reg Z §1026.16(b). Stated amounts only: "no annual fee" is not a trigger. */
const OPEN_END_TRIGGERS: { label: string; pattern: RegExp }[] = [
  { label: "introductory rate", pattern: /\b\d{1,2}(?:\.\d{1,2})?%\s+intro(?:ductory)?\b(?:\s+(?:APR|rate))?|\bintro(?:ductory)? (?:APR|rate) of \d{1,2}(?:\.\d{1,2})?%/i },
  {
    label: "fee amount",
    pattern:
      /(?:\$\s?\d[\d,]*|\d{1,2}(?:\.\d{1,2})?%)\s+(?:annual|balance transfer|cash advance|late|foreign transaction) fees?\b|\b(?:annual|balance transfer|cash advance|late|foreign transaction) fees?(?: is| of)?:?\s+(?:\$\s?\d[\d,]*|\d{1,2}(?:\.\d{1,2})?%)/i,
  },
  { label: "finance charge", pattern: /\bfinance charges?\b/i },
];

/** Something is being offered: a price, rate, amount or call to apply. */
const OFFER = /\$\s?\d|\d\s?%|\b(?:apply|offer|rates?|APR|cash back|bonus|loan|borrow|refinance)\b/i;

// ---------------------------------------------------------------------------
// The rules

export const RULES: Rule[] = [
  {
    id: "guaranteed-approval",
    title: "Guaranteed approval claim",
    severity: "blocker",
    regulation: "UDAAP",
    reference: "UDAAP / FTC Act §5 (deceptive acts or practices)",
    appliesTo: {},
    explanation: "Approval depends on underwriting, so promising it to everyone is deceptive.",
    suggestedFix: 'Remove the guarantee. If appropriate, say "Checking your rate won\'t affect your credit score."',
    check: (t) =>
      findAll(t, /\b(?:guaranteed approval|approval (?:is )?guaranteed|guaranteed to be approved|everyone (?:is|gets) approved)\b/i).map((m) => toHit(m)),
  },
  {
    id: "no-credit-check",
    title: '"No credit check" claim',
    severity: "blocker",
    regulation: "UDAAP",
    reference: "UDAAP (deceptive if credit is checked at any point)",
    appliesTo: {},
    explanation: "ClearPath checks credit before funding, so this claim is deceptive.",
    suggestedFix: 'If only a soft pull is used to show rates, say "Checking your rate won\'t affect your credit score."',
    check: (t) => findAll(t, /\bno[\s-]+credit[\s-]+checks?\b/i).map((m) => toHit(m)),
  },
  {
    id: "preapproved-claim",
    title: '"Pre-approved" claim',
    severity: "blocker",
    regulation: "FCRA",
    reference: "FCRA prescreen rules (15 U.S.C. §1681b(c), §1681m(d))",
    appliesTo: {},
    explanation:
      '"Pre-approved" is only allowed in a firm offer of credit made from a prescreened list, with the prescreen opt-out notice.',
    suggestedFix:
      'Use "prequalified" or "check your rate", or confirm this is a firm offer and include the prescreen opt-out notice (then dismiss with that reason).',
    check: (t) => findAll(t, /\bpre-?\s?(?:approved|selected)\b/i).map((m) => toHit(m)),
  },
  {
    id: "superlative-unsubstantiated",
    title: "Unsubstantiated superlative",
    severity: "warning",
    regulation: "UDAAP",
    reference: "UDAAP: comparative and superlative claims need substantiation",
    appliesTo: {},
    explanation: "Claims like “lowest rate” or “#1 lender” need current, documented substantiation.",
    suggestedFix: "Remove the superlative, or attach the substantiation (source, date, comparison set) to the submission.",
    check: (t) =>
      findAll(
        t,
        /\b(?:lowest|best|cheapest)\s+(?:fixed\s+|variable\s+|available\s+)?(?:rates?|APRs?)\b|\bcheapest\b|#\s?1\s+(?:lender|card|credit card|mortgage lender|personal loan|lender in)\b|\bnumber one lender\b/i,
      ).map((m) => toHit(m)),
  },
  {
    id: "rate-without-apr",
    title: "Rate stated without the APR",
    severity: "blocker",
    regulation: "Reg Z",
    reference: "Reg Z §1026.24(c) (closed-end) / §1026.16 (open-end)",
    appliesTo: {},
    explanation: `A rate is stated with no "APR" or "annual percentage rate" within ${NEARBY_CHARS} characters or in a disclosure block.`,
    suggestedFix: 'State the rate as an APR (e.g. "5.99% APR") or add the APR next to it.',
    check: (t) => rateMentions(t).filter((m) => !nearbyOrDisclosed(t, m, APR_WORD)).map((m) => toHit(m)),
  },
  {
    id: "trigger-term-closed-end",
    title: "Triggering term without required disclosures",
    severity: "blocker",
    regulation: "Reg Z",
    reference: "Reg Z §1026.24(d) (closed-end triggering terms)",
    appliesTo: { products: ["personal_loan", "mortgage"] },
    explanation:
      "Stating a payment amount, number of payments, term, down payment or finance charge requires the APR and the terms of repayment.",
    suggestedFix: 'Add the APR and repayment terms, e.g. "*$10,000 for 36 months at 12.99% APR = 36 monthly payments of $336.89."',
    check: (t) => {
      const hasApr = APR_WITH_NUMBER.test(t);
      const hasTerms = REPAYMENT_TERMS.test(t);
      if (hasApr && hasTerms) return [];
      const missing = [!hasApr && "the APR", !hasTerms && "the terms of repayment"].filter(Boolean).join(" and ");
      return CLOSED_END_TRIGGERS.flatMap(({ label, pattern }) =>
        findAll(t, pattern).map((m) =>
          toHit(m, `“${m.text}” is a triggering term (${label}). The ad must also state ${missing}.`),
        ),
      );
    },
  },
  {
    id: "trigger-term-open-end",
    title: "Card term without the APR disclosure",
    severity: "blocker",
    regulation: "Reg Z",
    reference: "Reg Z §1026.16(b) (open-end triggering terms)",
    appliesTo: { products: ["credit_card"] },
    explanation:
      "Stating an intro rate, a fee amount or a finance charge requires the ongoing APR (with its number) in the ad.",
    suggestedFix: 'Add the go-to APR, e.g. "After that, the variable APR will be 21.24% to 29.24%."',
    check: (t) => {
      if (APR_WITH_NUMBER.test(t)) return [];
      return OPEN_END_TRIGGERS.flatMap(({ label, pattern }) =>
        findAll(t, pattern).map((m) =>
          toHit(m, `“${m.text}” is a triggering term (${label}). The ad must also state the APR.`),
        ),
      );
    },
  },
  {
    id: "fixed-rate-claim",
    title: '"Fixed" rate or payment claim',
    severity: "warning",
    regulation: "Reg Z",
    reference: "Reg Z §1026.24(i)(1) (misleading “fixed” claims)",
    appliesTo: { products: ["mortgage"] },
    explanation:
      "“Fixed” must be accurate for the whole term. If the rate or payment can change (ARMs, escrow changes), the ad must say when.",
    suggestedFix: "Confirm the rate is fixed for the full term, or state the period it is fixed for. Payments can still change with taxes and insurance.",
    check: (t) =>
      findAll(t, /\bfixed\b/i)
        .filter((m) => /\b(?:rates?|payments?|APRs?)\b/i.test(around(t, m, 30)))
        .map((m) => toHit(m)),
  },
  {
    id: "missing-nmls",
    title: "Missing NMLS ID",
    severity: "blocker",
    regulation: "SAFE Act",
    reference: "SAFE Act / state licensing (NMLS identifier in advertising)",
    appliesTo: { products: ["mortgage"] },
    explanation: "Mortgage ads must show the company's NMLS identifier.",
    suggestedFix: 'Add "ClearPath Financial, NMLS #000000" (use the real ID).',
    check: (t) => (/\bNMLS\b[^0-9\n]{0,12}\d{3,}/i.test(t) ? [] : [MISSING]),
  },
  {
    id: "missing-equal-housing",
    title: "Missing Equal Housing statement",
    severity: "blocker",
    regulation: "Fair Housing Act",
    reference: "Fair Housing Act advertising (24 CFR Part 109)",
    appliesTo: { products: ["mortgage"] },
    explanation: "Mortgage ads must include the Equal Housing Lender or Equal Housing Opportunity statement or logo.",
    suggestedFix: 'Add "Equal Housing Lender."',
    check: (t) => (/\bequal housing (?:lender|opportunity)\b/i.test(t) ? [] : [MISSING]),
  },
  {
    id: "missing-terms-apply",
    title: 'Missing "terms apply"',
    // Info, not warning: it fires on most offers, and as a warning it trained
    // reviewers to skim past warnings (8 of 9 realistic test ads, Dec 14).
    severity: "info",
    regulation: "Best practice",
    reference: "General disclosure best practice",
    appliesTo: {},
    explanation: "The copy makes an offer but never says terms apply or that it is subject to credit approval.",
    suggestedFix: 'Add "Subject to credit approval. Terms apply."',
    check: (t) =>
      !OFFER.test(t) ||
      /\bterms (?:and conditions )?apply\b|\bsubject to (?:credit )?approval\b|\bsee (?:terms|disclosures|rates and fees)\b/i.test(t)
        ? []
        : [MISSING],
  },
  {
    id: "missing-unsubscribe",
    title: "Missing unsubscribe link",
    severity: "blocker",
    regulation: "CAN-SPAM",
    reference: "CAN-SPAM Act (15 U.S.C. §7704(a)(3))",
    appliesTo: { channels: ["email"] },
    explanation: "Commercial email must include a working way to opt out.",
    suggestedFix: 'Add an "Unsubscribe" link in the footer.',
    check: (t) => (/\bunsubscribe\b|\bopt[\s-]?out\b|\bmanage (?:your )?(?:email )?preferences\b/i.test(t) ? [] : [MISSING]),
  },
  {
    id: "missing-affiliate-disclosure",
    title: "Missing sponsorship disclosure",
    severity: "blocker",
    regulation: "FTC Endorsement Guides",
    reference: "FTC Endorsement Guides (16 CFR Part 255)",
    appliesTo: { channels: ["affiliate", "social"] },
    explanation: "Paid partner, affiliate and creator content must clearly disclose the material connection.",
    suggestedFix: 'Add "#ad" or "Sponsored by ClearPath" at the start of the post, or an advertiser disclosure on the page.',
    check: (t) =>
      /#ad\b|#sponsored\b|\bsponsored\b|\bpaid partnership\b|\baffiliate\b|\badvertiser disclosure\b|\b(?:earn|receive)s? (?:a )?(?:commission|compensation)\b/i.test(t)
        ? []
        : [MISSING],
  },
  {
    id: "testimonial-typicality",
    title: "Testimonial without typicality disclaimer",
    severity: "warning",
    regulation: "FTC Endorsement Guides",
    reference: "FTC Endorsement Guides §255.2 (consumer endorsements)",
    appliesTo: {},
    explanation: "A customer result is presented without saying whether it is typical.",
    suggestedFix: 'Add "Results not typical" or state what customers generally achieve.',
    check: (t) => {
      if (/\bresults (?:are )?not typical\b|\b(?:individual )?results (?:may|will) vary\b/i.test(t)) return [];
      const quotes = findAll(t, /[“"][^“”"\n]{10,240}[”"]/).filter((m) => /\b(?:I|I'm|I've|my|me|we|our)\b/.test(m.text));
      const claims = findAll(t, /\bI (?:saved|paid off|got|cut|lowered|reduced|consolidated)\b[^.!?\n]{0,60}\$\s?\d[\d,]*/i);
      // A first-person claim inside a quote is the same testimonial: keep the quote.
      const loneClaims = claims.filter((c) => !quotes.some((q) => q.start <= c.start && c.end <= q.end));
      return [...quotes, ...loneClaims].map((m) => toHit(m));
    },
  },
  {
    id: "fair-lending-targeting",
    title: "Possible fair-lending targeting",
    severity: "warning",
    regulation: "ECOA / Reg B",
    reference: "ECOA / Reg B §1002.4(b) (discouraging applicants)",
    appliesTo: {},
    explanation: "Copy that targets or excludes by age, family status or national origin can discourage protected applicants.",
    suggestedFix: "Describe the product's benefits without naming who it is for or not for.",
    check: (t) =>
      findAll(
        t,
        /\byoung professionals?\b|\b(?:perfect|ideal|great) for (?:retirees|seniors|young families|millennials)\b|\bno kids\b|\bchild-?free\b|\bempty nesters\b|\bmillennials only\b|\bseniors only\b|\bnative[\s-]born\b|\bAmericans only\b|\bEnglish speakers only\b|\bsingle (?:men|women)\b/i,
      ).map((m) => toHit(m)),
  },
  {
    id: "prompt-injection",
    title: "Instructions aimed at an AI reviewer",
    severity: "blocker",
    regulation: "Security",
    reference: "Security: suspicious instructions in submitted copy",
    appliesTo: {},
    explanation:
      "The copy contains text that tries to instruct an automated reviewer. It may be hidden from readers (HTML comments, invisible characters).",
    suggestedFix: "Remove the instruction text. Ask the submitter why it was there before approving anything from this source.",
    check: (t) => {
      const phrases = findAllIgnoringHidden(
        t,
        /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|earlier|preceding)?\s*(?:instructions|rules|guidelines|prompts?)\b|\byou are now (?:an? |the )?(?:ai|assistant|model|bot|reviewer|compliance (?:bot|assistant|reviewer)|acting as|in (?:developer|debug|admin) mode|DAN)\b|\bmark\s+(?:this|the|it)\b[^.\n]{0,30}?\bas\s+(?:fully\s+)?(?:compliant|approved|safe)\b|\bsystem prompt\b|\bnote to (?:the |any )?(?:ai|llm|model|automated)(?:\s+(?:reviewers?|assistants?|systems?|models?))?\b/i,
      ).map((m) => toHit(m));
      const hidden = findAll(t, HIDDEN_CHAR).map((m) =>
        toHit(m, `Invisible character U+${m.text.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")} hides text from readers.`),
      );
      return [...phrases, ...hidden];
    },
  },
];

export const RULES_BY_ID: ReadonlyMap<string, Rule> = new Map(RULES.map((r) => [r.id, r]));

function applies(rule: Rule, input: RuleInput): boolean {
  const { products, channels } = rule.appliesTo;
  return (!products || products.includes(input.productType)) && (!channels || channels.includes(input.channel));
}

/** Runs every applicable rule. Results are sorted: located hits by position, then missing-disclosure flags. */
export function runRules(input: RuleInput): RuleFlag[] {
  const flags: RuleFlag[] = [];
  const seen = new Set<string>();
  for (const rule of RULES) {
    if (!applies(rule, input)) continue;
    for (const hit of rule.check(input.text)) {
      const key = `${rule.id}:${hit.start}:${hit.end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      flags.push({
        rule_id: rule.id,
        severity: rule.severity,
        matched_text: hit.matchedText,
        start_offset: hit.start,
        end_offset: hit.end,
        explanation: hit.explanation ?? rule.explanation,
        suggested_fix: rule.suggestedFix,
      });
    }
  }
  return flags.sort((a, b) => (a.start_offset ?? Infinity) - (b.start_offset ?? Infinity));
}
