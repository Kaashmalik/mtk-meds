/**
 * Site facts in one place. Anything we have not confirmed is a PLACEHOLDER and is rendered
 * with a visible "placeholder" mark, so a draft never ships looking like a verified claim.
 * Override at deploy time with the NEXT_PUBLIC_* variables in .env.example.
 */
export const SITE = {
  name: "MTK Meds",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://mtkmeds.com",
  posUrl: process.env.NEXT_PUBLIC_POS_URL ?? "https://pos.mtkmeds.com",
  tagline: "The pharmacy operating system for Pakistan",
  description:
    "Offline counter billing, batch and expiry control, khata, recalls and an owner view for Pakistani pharmacies. Built by MTK Codex.",
  /** Sales WhatsApp in international format without "+", e.g. 923001234567. Empty = form only. */
  whatsapp: process.env.NEXT_PUBLIC_SALES_WHATSAPP ?? "",
  email: process.env.NEXT_PUBLIC_SALES_EMAIL ?? "hello@mtkmeds.com",
  supportHours: "Mon–Sat, 9 am – 9 pm PKT",
  supportHoursPlaceholder: true,
  maker: { name: "MTK Codex", url: "https://mtkcodex.com" },
} as const;

export const FOUNDER = {
  name: "Muhammad Kashif",
  role: "Founder, MTK Codex",
  photo: "/images/founder.jpg",
} as const;

/** Plans as seeded in supabase/migrations/…0400_subscriptions_admin.sql (D-21; Master §5 price experiments). */
export const PLANS = [
  {
    id: "core",
    name: "Core",
    pricePaisa: 400_000,
    for: "One counter, one pharmacy",
    limits: { branches: 1, tills: 1, staff: 5 },
    includes: ["Offline counter billing", "Batches, expiry and FEFO", "Receiving, purchase orders, supplier returns", "Khata and shift close", "Recalls and complaints", "Online storefront listing"],
  },
  {
    id: "professional",
    name: "Professional",
    pricePaisa: 800_000,
    for: "Busy single pharmacy",
    limits: { branches: 1, tills: 2, staff: 15 },
    includes: ["Everything in Core", "Second till", "Owner app on your phone"],
  },
  {
    id: "chain",
    name: "Chain",
    pricePaisa: 2_200_000,
    for: "Up to three branches",
    limits: { branches: 3, tills: 6, staff: 50 },
    includes: ["Everything in Professional", "Branch transfers", "Head-office approvals", "Replenishment suggestions"],
  },
] as const;
