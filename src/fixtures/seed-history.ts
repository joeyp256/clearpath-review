/**
 * Three weeks of everyday work for the demo: assets that were approved, sent
 * back and fixed, and a few still open. Copy only; the seed script runs the
 * rules over every version. All companies, people and URLs are fictional.
 */
import type { SeedAsset } from "./seed-assets";

const FOOTER = "ClearPath Financial, 100 Market Street, San Francisco, CA 94105";
const UNSUB = `Unsubscribe or manage your email preferences at clearpath.example/preferences.\n${FOOTER}`;
const CARD_TERMS =
  "0% intro APR on balance transfers for 18 months from account opening. After that, the variable APR will be 21.24% to 29.24%, based on your creditworthiness. Balance transfer fee: 3% of each transfer ($5 minimum).";
const LOAN_TERMS =
  "Personal loan APRs range from 8.99% to 35.99%. Terms from 24 to 60 months. Example: a $10,000 loan over 36 months at 14.99% APR has 36 monthly payments of $346.61. Subject to credit approval.";
const MORTGAGE_FOOTER = "ClearPath Home Lending, NMLS #482913. Equal Housing Lender.";

export const balanceTransferBanner: SeedAsset = {
  key: "balance-transfer-banner",
  title: "Balance transfer display banner",
  productType: "credit_card",
  channel: "display",
  versions: [
    {
      body: `Move your balance. Keep more of your money.
ClearPath Cash+ Card. ${CARD_TERMS}
Subject to credit approval. Terms apply.`,
    },
  ],
};

export const creditBuilderPartnerPost: SeedAsset = {
  key: "credit-builder-partner-post",
  title: "Mystery Machine Media: debt consolidation article",
  productType: "personal_loan",
  channel: "affiliate",
  partnerName: "Mystery Machine Media",
  versions: [
    {
      body: `Is a debt consolidation loan right for you?

If you're juggling three or four card payments, rolling them into one fixed monthly payment can make your budget easier to manage. ClearPath personal loans let you check your rate without affecting your credit score.

${LOAN_TERMS}

Check your rate at clearpath.example/loans.`,
    },
    {
      body: `Advertising disclosure: Mystery Machine Media earns a commission when you apply through our links.

Is a debt consolidation loan right for you?

If you're juggling three or four card payments, rolling them into one fixed monthly payment can make your budget easier to manage. ClearPath personal loans let you check your rate without affecting your credit score.

${LOAN_TERMS}

Check your rate at clearpath.example/loans.`,
      changeNote: "Added the advertising disclosure at the top of the article.",
    },
  ],
};

export const firstTimeBuyerEmail: SeedAsset = {
  key: "first-time-buyer-email",
  title: "Mortgage prequal email: first-time buyers",
  productType: "mortgage",
  channel: "email",
  versions: [
    {
      body: `Subject: See what you could afford in about 5 minutes

Buying your first home starts with knowing your budget. Prequalify with ClearPath in about 5 minutes. It won't affect your credit score.

Prequalification is not a commitment to lend. Terms apply.

${UNSUB}`,
    },
    {
      body: `Subject: See what you could afford in about 5 minutes

Buying your first home starts with knowing your budget. Prequalify with ClearPath in about 5 minutes. It won't affect your credit score.

Prequalification is not a commitment to lend. Terms apply.

${MORTGAGE_FOOTER}
${UNSUB}`,
      changeNote: "Added the NMLS ID and the Equal Housing Lender line to the footer.",
    },
  ],
};

export const cashPlusSearchAd: SeedAsset = {
  key: "cash-plus-search-ad",
  title: "Cash+ Card search ad",
  productType: "credit_card",
  channel: "display",
  versions: [
    {
      body: `ClearPath Cash+ Card | Our lowest APR ever on Cash+
Unlimited 2% cash back, no annual fee. Variable APR 21.24% to 29.24%. Subject to credit approval. Terms apply.`,
    },
  ],
};

export const loanLensListing: SeedAsset = {
  key: "loanlens-listing",
  title: "LoanLens comparison listing",
  productType: "personal_loan",
  channel: "affiliate",
  partnerName: "LoanLens",
  versions: [
    {
      body: `Advertiser disclosure: LoanLens is paid by the lenders listed on this page.

ClearPath Personal Loans
Rates from 8.99%
Loan amounts $2,000 to $40,000
Check your rate in minutes.`,
    },
    {
      body: `Advertiser disclosure: LoanLens is paid by the lenders listed on this page.

ClearPath Personal Loans
APRs from 8.99% to 35.99%
Loan amounts $2,000 to $40,000
Check your rate in minutes. Subject to credit approval. Terms apply.`,
      changeNote: "Changed the rate to the APR range and added the approval line.",
    },
  ],
};

export const webinarEmail: SeedAsset = {
  key: "debt-webinar-email",
  title: "Debt payoff webinar invite",
  productType: "personal_loan",
  channel: "email",
  versions: [
    {
      body: `Subject: Free webinar: a plan for paying down debt in 2027

Join ClearPath's money coaches on January 7 for a free 30-minute session on budgeting, payoff strategies and when a consolidation loan does or doesn't make sense.

Save your seat at clearpath.example/webinar.

${UNSUB}`,
    },
  ],
};

export const referFriendPage: SeedAsset = {
  key: "refer-a-friend-page",
  title: "Cash+ Card refer-a-friend page",
  productType: "credit_card",
  channel: "landing_page",
  versions: [
    {
      body: `Share Cash+ and earn $100

Refer a friend to the ClearPath Cash+ Card. When they're approved and spend $500 in their first 3 months, you both get $100 in cash back. Up to 10 referrals per year.

Cash+ Card: unlimited 2% cash back, no annual fee. Variable APR 21.24% to 29.24%, based on your creditworthiness.

Subject to credit approval. Terms apply. See clearpath.example/refer/terms.`,
    },
  ],
};

export const budgetingReel: SeedAsset = {
  key: "budgeting-reel",
  title: "Creator reel: holiday budgeting",
  productType: "personal_loan",
  channel: "social",
  partnerName: "@MoneyWithDaphne (creator)",
  versions: [
    {
      body: `I paid off $12,000 of credit card debt in 8 months with a ClearPath loan, and you can too! One payment, way less stress. Link in bio to check your rate.`,
    },
    {
      body: `#ad Paid partnership with ClearPath. Consolidating my cards into one ClearPath loan made my payments easier to track. My experience isn't typical and your results will vary. Check your rate (it won't affect your credit score) at the link in bio. APRs 8.99% to 35.99%, subject to credit approval.`,
      changeNote: "Added #ad and the paid partnership line, softened the payoff claim and added the APR range.",
    },
  ],
};

export const statementInsert: SeedAsset = {
  key: "statement-insert",
  title: "Year-end statement insert",
  productType: "credit_card",
  channel: "display",
  versions: [
    {
      body: `Your 2026 in cash back

Thanks for being a Cash+ cardmember. Your year-end summary is ready in the ClearPath app, with your cash back by category and month.

Questions? Call 1-800-555-0142.`,
    },
  ],
};

export const homeEquityAlert: SeedAsset = {
  key: "home-equity-alert",
  title: "Home equity rate alert email",
  productType: "mortgage",
  channel: "email",
  versions: [
    {
      body: `Subject: Rates just dropped. Lock 6.25% today.

Homeowners: tap into your equity with a fixed-rate home equity loan from ClearPath. Lock 6.25% for 15 years before rates go back up.

Check your rate at clearpath.example/home-equity.

${UNSUB}`,
    },
  ],
};

export const appBanner: SeedAsset = {
  key: "app-banner",
  title: "Cash+ Card in-app upgrade banner",
  productType: "credit_card",
  channel: "display",
  versions: [
    {
      body: `You're pre-approved for Cash+ Platinum! Upgrade in one tap and get 0% APR for 21 months.`,
    },
  ],
};

export const loanLensTopFive: SeedAsset = {
  key: "loanlens-top-five",
  title: "LoanLens: top 5 personal loans for 2027",
  productType: "personal_loan",
  channel: "affiliate",
  partnerName: "LoanLens",
  versions: [
    {
      body: `Advertiser disclosure: LoanLens is paid by the lenders listed on this page.

#1 ClearPath: the lowest rates we've seen this year. Borrow up to $40,000 with fixed monthly payments and funding as soon as the next business day.

APRs from 8.99% to 35.99%. Subject to credit approval.`,
    },
  ],
};

export const studentCardPage: SeedAsset = {
  key: "student-card-page",
  title: "Student card landing page",
  productType: "credit_card",
  channel: "landing_page",
  versions: [
    {
      body: `Build credit while you're in school.

The ClearPath Student Card is made for students who are just getting started. No credit history? No problem.

1.5% cash back on every purchase. $0 annual fee. Free credit score tracking.

Most students are approved, even with no credit history.

See rates, fees and terms. Subject to credit approval.`,
    },
  ],
};

export const retargetingAd: SeedAsset = {
  key: "retargeting-ad",
  title: "Personal loan retargeting display ad",
  productType: "personal_loan",
  channel: "display",
  versions: [
    {
      body: `Still thinking it over? Get up to $40,000 with guaranteed approval and payments as low as $199 a month. Apply in 5 minutes.`,
    },
  ],
};

export const HISTORY_ASSETS: SeedAsset[] = [
  balanceTransferBanner,
  creditBuilderPartnerPost,
  firstTimeBuyerEmail,
  cashPlusSearchAd,
  loanLensListing,
  webinarEmail,
  referFriendPage,
  budgetingReel,
  statementInsert,
  homeEquityAlert,
  appBanner,
  loanLensTopFive,
  studentCardPage,
  retargetingAd,
];
