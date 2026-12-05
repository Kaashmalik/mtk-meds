/**
 * Storefront showcase catalogue, shaped like the real model (Catalog plan §2):
 * medicine identity (ingredients · strength · form) -> trade pack (brand, maker, conversion) -> branch offer (MRP, stock freshness).
 *
 * Brands are FICTIONAL (same convention as packages/server/src/seed.ts). Photos show the product type, not the exact pack.
 * Prices are illustrative MRPs in integer paisa. Controlled ("schedule-controlled") packs exist in the data
 * so the listing rule can be shown and tested, but they are never listed (Master §5, marketplace rules).
 */
import { baseUnitsPer, formatPKR, percentOf, stockFreshness, type PackConversion, type Paisa } from "@mtk/domain";

export type Schedule = null | "prescription" | "schedule-controlled";

export type CategoryId =
  | "pain-fever" | "cough-cold" | "stomach" | "antibiotics" | "diabetes" | "heart-bp"
  | "respiratory" | "vitamins" | "devices" | "baby" | "first-aid";

export const CATEGORIES: readonly { id: CategoryId; name: string; urdu: string; image: string; group: "otc" | "rx" | "health" }[] = [
  { id: "pain-fever", name: "Pain and fever", urdu: "درد اور بخار", image: "blister-strip", group: "otc" },
  { id: "cough-cold", name: "Cough and cold", urdu: "کھانسی نزلہ", image: "syrup-bottle", group: "otc" },
  { id: "stomach", name: "Stomach and digestion", urdu: "معدہ", image: "ors-sachet", group: "otc" },
  { id: "antibiotics", name: "Antibiotics", urdu: "اینٹی بائیوٹک", image: "blister-strips", group: "rx" },
  { id: "diabetes", name: "Diabetes care", urdu: "شوگر", image: "pills-blister", group: "rx" },
  { id: "heart-bp", name: "Heart and blood pressure", urdu: "دل اور بلڈ پریشر", image: "pill-bottle", group: "rx" },
  { id: "respiratory", name: "Asthma and breathing", urdu: "دمہ", image: "inhaler", group: "rx" },
  { id: "vitamins", name: "Vitamins and supplements", urdu: "وٹامنز", image: "vitamins", group: "health" },
  { id: "devices", name: "Health devices", urdu: "طبی آلات", image: "bp-monitor", group: "health" },
  { id: "baby", name: "Baby care", urdu: "بچوں کی دیکھ بھال", image: "diaper", group: "health" },
  { id: "first-aid", name: "First aid", urdu: "ابتدائی طبی امداد", image: "thermometer", group: "health" },
];

const tabs = (strips: number, perStrip: number, unit = "tablet"): PackConversion => ({
  version: 1,
  levels: [
    { unit: "box", key: "b", contains: strips, sellable: true },
    { unit: "strip", key: "s", contains: perStrip, sellable: true },
    { unit, key: unit[0]!, sellable: true },
  ],
});
const single = (unit: string): PackConversion => ({ version: 1, levels: [{ unit, key: unit[0]!, sellable: true }] });

export interface Pack {
  id: string;
  brand: string;
  ingredients: string[];
  strength: string;
  form: string;
  maker: string;
  conversion: PackConversion;
  /** What the customer buys online: a whole box (or the single unit). Loose strips are sold at the counter. */
  packLabel: string;
  mrpPaisa: Paisa;
  schedule: Schedule;
  category: CategoryId;
  image: string;
  /** Minutes since the branch till last reported stock for this pack (null = never). */
  stockCheckedMins: number | null;
  inStock: boolean;
  trending?: boolean;
}

const PACKS: Pack[] = [
  { id: "paracil-500", brand: "Paracil", ingredients: ["paracetamol"], strength: "500 mg", form: "tablet", maker: "Demo Labs", conversion: tabs(10, 10), packLabel: "Box of 10 strips × 10", mrpPaisa: 30_000, schedule: null, category: "pain-fever", image: "blister-strip", stockCheckedMins: 4, inStock: true, trending: true },
  { id: "paracil-1000", brand: "Paracil", ingredients: ["paracetamol"], strength: "1000 mg", form: "tablet", maker: "Demo Labs", conversion: tabs(5, 10), packLabel: "Box of 5 strips × 10", mrpPaisa: 42_000, schedule: null, category: "pain-fever", image: "pills-blister", stockCheckedMins: 4, inStock: true },
  { id: "ibufen-400", brand: "Ibufen", ingredients: ["ibuprofen"], strength: "400 mg", form: "tablet", maker: "Demo Labs", conversion: tabs(3, 10), packLabel: "Box of 3 strips × 10", mrpPaisa: 18_000, schedule: null, category: "pain-fever", image: "tablets-mix", stockCheckedMins: 4, inStock: true, trending: true },
  { id: "kofrest-syrup", brand: "Kofrest", ingredients: ["dextromethorphan", "guaifenesin"], strength: "120 ml", form: "syrup", maker: "Demo Care", conversion: single("bottle"), packLabel: "Bottle, 120 ml", mrpPaisa: 26_500, schedule: null, category: "cough-cold", image: "syrup-bottle", stockCheckedMins: 9, inStock: true, trending: true },
  { id: "cetrin-10", brand: "Cetrin", ingredients: ["cetirizine"], strength: "10 mg", form: "tablet", maker: "Demo Pharma", conversion: tabs(1, 10), packLabel: "Strip of 10", mrpPaisa: 9_500, schedule: null, category: "cough-cold", image: "blister-strip", stockCheckedMins: 9, inStock: true },
  { id: "ors-sachet", brand: "ORS Sachet", ingredients: ["oral rehydration salts"], strength: "20.5 g", form: "powder", maker: "Demo Care", conversion: single("sachet"), packLabel: "Sachet, makes 1 litre", mrpPaisa: 8_000, schedule: null, category: "stomach", image: "ors-sachet", stockCheckedMins: 4, inStock: true, trending: true },
  { id: "omepra-20", brand: "Omepra", ingredients: ["omeprazole"], strength: "20 mg", form: "capsule", maker: "Demo Pharma", conversion: tabs(1, 14, "capsule"), packLabel: "Box of 14 capsules", mrpPaisa: 32_000, schedule: "prescription", category: "stomach", image: "capsules", stockCheckedMins: 12, inStock: true },
  { id: "amoxiclav-625", brand: "Amoxiclav", ingredients: ["amoxicillin", "clavulanic acid"], strength: "625 mg", form: "tablet", maker: "Demo Pharma", conversion: tabs(1, 6), packLabel: "Box of 6 tablets", mrpPaisa: 51_000, schedule: "prescription", category: "antibiotics", image: "blister-strips", stockCheckedMins: 12, inStock: true, trending: true },
  { id: "azithro-500", brand: "Azithro", ingredients: ["azithromycin"], strength: "500 mg", form: "tablet", maker: "Demo Pharma", conversion: tabs(1, 3), packLabel: "Box of 3 tablets", mrpPaisa: 44_000, schedule: "prescription", category: "antibiotics", image: "blister-strip", stockCheckedMins: 12, inStock: false },
  { id: "glipizide-5", brand: "Glipizide Demo", ingredients: ["glipizide"], strength: "5 mg", form: "tablet", maker: "Demo Pharma", conversion: tabs(3, 10), packLabel: "Box of 3 strips × 10", mrpPaisa: 22_000, schedule: "prescription", category: "diabetes", image: "pills-blister", stockCheckedMins: 20, inStock: true },
  { id: "metfor-500", brand: "Metfor", ingredients: ["metformin"], strength: "500 mg", form: "tablet", maker: "Demo Pharma", conversion: tabs(5, 10), packLabel: "Box of 5 strips × 10", mrpPaisa: 27_500, schedule: "prescription", category: "diabetes", image: "pill-bottle", stockCheckedMins: 20, inStock: true },
  { id: "amlo-5", brand: "Amlo", ingredients: ["amlodipine"], strength: "5 mg", form: "tablet", maker: "Demo Pharma", conversion: tabs(2, 10), packLabel: "Box of 2 strips × 10", mrpPaisa: 31_000, schedule: "prescription", category: "heart-bp", image: "pill-bottle", stockCheckedMins: 20, inStock: true },
  { id: "salbu-inhaler", brand: "Salbu Inhaler", ingredients: ["salbutamol"], strength: "100 mcg/dose", form: "inhaler", maker: "Demo Pharma", conversion: single("inhaler"), packLabel: "200 doses", mrpPaisa: 56_000, schedule: "prescription", category: "respiratory", image: "inhaler", stockCheckedMins: 30, inStock: true },
  { id: "sunvit-d3", brand: "Sunvit D3", ingredients: ["cholecalciferol"], strength: "4000 IU", form: "softgel", maker: "Demo Nutrition", conversion: single("pack"), packLabel: "30 softgels", mrpPaisa: 65_000, schedule: null, category: "vitamins", image: "softgels", stockCheckedMins: 6, inStock: true, trending: true },
  { id: "omega-3", brand: "Omega-3 Fish Oil", ingredients: ["fish oil"], strength: "1000 mg", form: "softgel", maker: "Demo Nutrition", conversion: single("bottle"), packLabel: "Bottle of 60", mrpPaisa: 145_000, schedule: null, category: "vitamins", image: "vitamin-bottle", stockCheckedMins: 6, inStock: true },
  { id: "multivit-daily", brand: "Multivit Daily", ingredients: ["multivitamin"], strength: "1 a day", form: "tablet", maker: "Demo Nutrition", conversion: single("bottle"), packLabel: "Bottle of 30", mrpPaisa: 89_000, schedule: null, category: "vitamins", image: "vitamins", stockCheckedMins: 6, inStock: true },
  { id: "bp-digital", brand: "Digital BP Monitor", ingredients: [], strength: "Upper arm", form: "device", maker: "Demo Devices", conversion: single("unit"), packLabel: "With cuff 22–36 cm", mrpPaisa: 650_000, schedule: null, category: "devices", image: "bp-monitor", stockCheckedMins: 45, inStock: true, trending: true },
  { id: "bp-aneroid", brand: "Aneroid BP Set", ingredients: [], strength: "Adult cuff", form: "device", maker: "Demo Devices", conversion: single("unit"), packLabel: "Cuff, bulb and gauge", mrpPaisa: 280_000, schedule: null, category: "devices", image: "bp-manual", stockCheckedMins: 45, inStock: true },
  { id: "oximeter", brand: "Pulse Oximeter", ingredients: [], strength: "Fingertip", form: "device", maker: "Demo Devices", conversion: single("unit"), packLabel: "With batteries", mrpPaisa: 220_000, schedule: null, category: "devices", image: "oximeter", stockCheckedMins: 45, inStock: true },
  { id: "nebulizer", brand: "Compressor Nebulizer", ingredients: [], strength: "Adult and child masks", form: "device", maker: "Demo Devices", conversion: single("unit"), packLabel: "Kit", mrpPaisa: 780_000, schedule: null, category: "devices", image: "nebulizer", stockCheckedMins: 45, inStock: false },
  { id: "thermometer", brand: "Digital Thermometer", ingredients: [], strength: "Flexible tip", form: "device", maker: "Demo Devices", conversion: single("unit"), packLabel: "1 unit", mrpPaisa: 45_000, schedule: null, category: "first-aid", image: "thermometer", stockCheckedMins: 45, inStock: true },
  { id: "diapers-m", brand: "Soft Baby Diapers", ingredients: [], strength: "Size 3 (6–10 kg)", form: "diaper", maker: "Demo Care", conversion: single("pack"), packLabel: "Pack of 40", mrpPaisa: 210_000, schedule: null, category: "baby", image: "diaper", stockCheckedMins: 15, inStock: true },
  // Controlled: in the data to prove the listing rule; never shown.
  { id: "calmazepam-5", brand: "Calmazepam Demo", ingredients: ["diazepam"], strength: "5 mg", form: "tablet", maker: "Demo Pharma", conversion: tabs(1, 10), packLabel: "Strip of 10", mrpPaisa: 9_000, schedule: "schedule-controlled", category: "pain-fever", image: "blister-strip", stockCheckedMins: 4, inStock: true },
];

/** What a listing card needs; plain data so it can cross into client components. */
export interface Listing {
  id: string;
  name: string;
  brand: string;
  strength: string;
  form: string;
  generic: string;
  maker: string;
  packLabel: string;
  unitsPerPack: number;
  baseUnit: string;
  mrpPaisa: number;
  pricePaisa: number;
  mrp: string;
  price: string;
  perUnit: string | null;
  rx: boolean;
  category: CategoryId;
  image: string;
  stockLabel: string;
  available: boolean;
  trending: boolean;
}

/** Storefront offer rule: every medicine (not devices or baby care) at a flat discount off the printed MRP. */
export interface OfferRule { medicineDiscountBp: number }

const MEDICINE_FORMS = new Set(["tablet", "capsule", "syrup", "powder", "inhaler", "softgel"]);

/** Price after the shop's discount; integer paisa, rounded half-up by the domain helper. */
export function offerPrice(p: Pick<Pack, "mrpPaisa" | "form">, rule: OfferRule): Paisa {
  if (!MEDICINE_FORMS.has(p.form) || rule.medicineDiscountBp <= 0) return p.mrpPaisa;
  return p.mrpPaisa - percentOf(p.mrpPaisa, rule.medicineDiscountBp);
}

/** "PKR 1,250.00" -> "Rs 1,250"; keeps paisa only when there are some. */
export function rs(paisa: Paisa): string {
  return formatPKR(paisa).replace("PKR ", "Rs ").replace(/\.00$/, "");
}

/** Listing rule: never controlled; stock older than 24 h is shown as "ask the shop", not as available. */
export function listings(rule: OfferRule, now = new Date()): Listing[] {
  return PACKS.filter((p) => p.schedule !== "schedule-controlled").map((p) => listingOf(p, rule, now));
}

/** One pack as the storefront shows it. Does not apply the controlled-medicine rule: use `listings()` for that. */
export function listingOf(p: Pack, rule: OfferRule, now = new Date()): Listing {
    const price = offerPrice(p, rule);
    const base = p.conversion.levels[p.conversion.levels.length - 1]!.unit;
    const top = p.conversion.levels[0]!.unit;
    const units = baseUnitsPer(p.conversion, top);
    const checkedAt = p.stockCheckedMins === null ? null : new Date(now.getTime() - p.stockCheckedMins * 60_000).toISOString();
    const fresh = stockFreshness(checkedAt, now);
    return {
      id: p.id,
      name: `${p.brand} ${p.strength}`.trim(),
      brand: p.brand,
      strength: p.strength,
      form: p.form,
      generic: p.ingredients.join(" + "),
      maker: p.maker,
      packLabel: p.packLabel,
      unitsPerPack: units,
      baseUnit: base,
      mrpPaisa: p.mrpPaisa,
      pricePaisa: price,
      mrp: rs(p.mrpPaisa),
      price: rs(price),
      perUnit: units > 1 ? `${rs(Math.round(price / units))} per ${base}` : null,
      rx: p.schedule === "prescription",
      category: p.category,
      image: p.image,
      stockLabel: !fresh.fresh ? "Ask the shop about stock" : p.inStock ? fresh.label.replace("Stock checked", "In stock, checked") : "Out of stock",
      available: fresh.fresh && p.inStock,
      trending: !!p.trending,
    };
}

/** For tests: the raw packs, including controlled ones. */
export const ALL_PACKS: readonly Pack[] = PACKS;
