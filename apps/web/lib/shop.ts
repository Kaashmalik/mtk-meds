/**
 * Hadi Medical Hall: the pharmacy shown in the storefront showcase.
 * Owner name and WhatsApp come from the earlier approved mockup (hadi-medical-hall.html).
 * Everything flagged `placeholder` must be replaced with the shop's verified details (licence copy on file
 * with MTK verification, D-19) before this page is shown to the public as the shop's real storefront.
 */
export interface Field<T = string> { value: T; placeholder: boolean }

export const SHOP = {
  name: "Hadi Medical Hall",
  urdu: "ہادی میڈیکل ہال",
  town: "Jhugiwala",
  owner: { value: "Syed Zafar Abbas", placeholder: false } as Field,
  whatsapp: { value: "0324-9919301", placeholder: false } as Field,
  whatsappIntl: "923249919301",
  address: { value: "Main Bazaar, Jhugiwala", placeholder: true } as Field,
  licence: { value: "Retail drug sale licence no. to be confirmed", placeholder: true } as Field,
  licenceVerifiedOn: { value: "Pending MTK verification", placeholder: true } as Field,
  pharmacist: { value: "Qualified person on duty during opening hours", placeholder: true } as Field,
  /** Medicines (not devices or baby care) off the printed MRP, in basis points. */
  medicineDiscountBp: 1400,
  hours: {
    placeholder: true,
    // [day, open, close] in minutes after midnight, PKT. Sunday first.
    days: [
      ["Sunday", 10 * 60, 22 * 60],
      ["Monday", 8 * 60, 23 * 60],
      ["Tuesday", 8 * 60, 23 * 60],
      ["Wednesday", 8 * 60, 23 * 60],
      ["Thursday", 8 * 60, 23 * 60],
      ["Friday", 8 * 60, 23 * 60],
      ["Saturday", 8 * 60, 23 * 60],
    ] as [string, number, number][],
  },
  /** Holds expire after this long; the shop's 5-minute job releases them (POST /api/jobs/market). */
  holdMinutes: 60,
} as const;

export function fmtTime(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  const ap = h >= 12 ? "pm" : "am";
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${ap}` : `${h12} ${ap}`;
}
