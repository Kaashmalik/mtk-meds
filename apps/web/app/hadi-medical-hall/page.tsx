import { prescriptionConsentText } from "@mtk/domain";
import { Storefront } from "@/components/store/Storefront";
import { CATEGORIES, listings } from "@/lib/catalogue";
import { CREDITS, credit, photo } from "@/lib/credits";
import { SHOP } from "@/lib/shop";

// Stock freshness labels are relative to "now": rebuild the page every 5 minutes.
export const revalidate = 300;

export default function HadiMedicalHall() {
  const items = listings({ medicineDiscountBp: SHOP.medicineDiscountBp });
  const cats = CATEGORIES.map((c) => ({ ...c, src: photo(c.image), alt: CREDITS[c.image]!.alt }));
  const images = Object.fromEntries(Object.keys(CREDITS).map((k) => [k, { src: photo(k), alt: CREDITS[k]!.alt, credit: credit(k) }]));
  return (
    <Storefront
      items={items}
      categories={cats}
      images={images}
      consentTemplate={prescriptionConsentText(SHOP.name, "{order}")}
    />
  );
}
