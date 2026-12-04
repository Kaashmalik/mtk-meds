import type { Lot, PackConversion } from "@mtk/domain";
import { asUser, type Database } from "./db";

export interface BranchCatalogItem {
  id: string;
  brand: string;
  strength: string;
  form: string;
  ingredients: string[];
  codes: string[];
  aliases: string[];
  conversion: PackConversion;
  packPrice: number;
  scheduleClass?: string;
  lots: Lot[];
}

/** Everything a till needs to sell offline in one branch (RLS-scoped to the user). */
export async function loadBranchCatalog(db: Database, userId: string, branchId: string): Promise<BranchCatalogItem[]> {
  return asUser(db, userId, async (tx) => {
    const { rows } = await tx.query<{
      id: string; brand: string; strength: string; form: string; ingredients: string[]; codes: string[];
      aliases: string[]; conversion: PackConversion; pack_price_paisa: string | number; schedule_class: string | null;
      lots: { id: string; batch: string; expiry: string; available: number; status: Lot["status"] }[] | null;
    }>(
      `select p.id, p.brand, i.strength, i.form, i.ingredients, p.codes, p.aliases, p.conversion,
              o.pack_price_paisa, i.schedule_class,
              (select json_agg(json_build_object('id', b.lot_id, 'batch', b.batch, 'expiry', b.expiry::text,
                                                 'available', b.on_hand, 'status', b.status) order by b.expiry)
                 from public.lot_balances b where b.pack_id = p.id and b.branch_id = o.branch_id) as lots
         from public.offers o
         join public.trade_packs p on p.id = o.pack_id
         join public.medicine_identities i on i.id = p.identity_id
        where o.branch_id = $1 and o.active
        order by p.brand, i.strength`,
      [branchId],
    );
    return rows.map((r) => ({
      id: r.id,
      brand: r.brand,
      strength: r.strength,
      form: r.form,
      ingredients: r.ingredients,
      codes: r.codes,
      aliases: r.aliases,
      conversion: r.conversion,
      packPrice: Number(r.pack_price_paisa),
      ...(r.schedule_class ? { scheduleClass: r.schedule_class } : {}),
      lots: (r.lots ?? []).map((l) => ({ ...l, available: Number(l.available) })),
    }));
  });
}
