import {
  createOperation,
  priceSale,
  proposeFefo,
  settle,
  type CreditAccount,
  type SaleLineInput,
  type Tender,
} from "@mtk/domain";
import { getMeta, type CatalogItem, type DeviceIdentity, type LocalSale, type MtkLocalDb, type SalePayload } from "./db";

export interface CartLine {
  packId: string;
  quantity: Readonly<Record<string, number>>;
  discountBp?: number;
}

export interface SaveSaleInput {
  lines: readonly CartLine[];
  tenders: readonly Tender[];
  credit?: CreditAccount;
  creditOverrideBy?: string;
  /** Pakistan date used for expiry checks. */
  today: string;
  now?: Date;
}

export interface SavedSale {
  sale: LocalSale;
  change: number;
  shortfalls: { packId: string; quantity: number }[];
}

export class SaveError extends Error {
  override name = "SaveError";
}

/**
 * Save a completed sale on this device: the sale row, the outbox operation and the
 * local lot quantities are written in ONE IndexedDB transaction. If it fails,
 * nothing is saved and the UI must not show success (Master §3).
 *
 * The operation (incl. its SHA-256 hash) is built BEFORE the transaction because
 * IndexedDB transactions must not await non-database work. Optimistic check:
 * if another tab took the sequence number meanwhile, we rebuild and retry.
 */
export async function saveSaleLocally(db: MtkLocalDb, input: SaveSaleInput): Promise<SavedSale> {
  const identity = await getMeta<DeviceIdentity>(db, "identity");
  if (!identity) throw new SaveError("this till is not enrolled");
  const now = input.now ?? new Date();

  const items = await db.catalog.bulkGet(input.lines.map((l) => l.packId));
  const byId = new Map<string, CatalogItem>();
  items.forEach((item, i) => {
    if (!item) throw new SaveError(`unknown pack ${input.lines[i]!.packId}`);
    byId.set(item.id, item);
  });

  const saleInputs: SaleLineInput[] = input.lines.map((l) => {
    const item = byId.get(l.packId)!;
    return {
      snapshot: {
        packId: item.id,
        name: item.brand,
        strength: item.strength,
        form: item.form,
        conversion: item.conversion,
        packPrice: item.packPrice,
        scheduleClass: item.scheduleClass,
      },
      quantity: l.quantity,
      ...(l.discountBp !== undefined ? { discountBp: l.discountBp } : {}),
    };
  });
  const totals = priceSale(saleInputs);
  const payment = settle(totals.total, input.tenders, input.credit, input.creditOverrideBy ? { creditOverrideBy: input.creditOverrideBy } : {});

  // FEFO over the locally known lots. A shortfall does NOT stop a physical sale:
  // it is posted and reconciled later (D-06); we report it so the UI can warn.
  const allocations: SalePayload["allocations"] = [];
  const shortfalls: SavedSale["shortfalls"] = [];
  totals.lines.forEach((line) => {
    const item = byId.get(line.snapshot.packId)!;
    const fefo = proposeFefo(item.lots, line.baseQuantity, input.today);
    fefo.allocations.forEach((a) => allocations.push({ packId: item.id, lotId: a.lotId, quantity: a.quantity }));
    if (fefo.shortfall > 0) shortfalls.push({ packId: item.id, quantity: fefo.shortfall });
  });

  const payload: SalePayload = {
    total: totals.total,
    unverifiedQr: payment.unverifiedQr,
    soldAt: now.toISOString(),
    lines: totals.lines.map((l) => ({ ...l })),
    tenders: payment.tenders,
    allocations,
    unallocated: shortfalls,
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    const seq = (await getMeta<number>(db, "nextSeq")) ?? 1;
    const op = await createOperation({ ...identity, deviceSeq: seq, type: "sale.completed", payload }, now);
    const sale: LocalSale = { opId: op.opId, deviceSeq: seq, createdAt: op.createdAt, total: totals.total, payload };
    const committed = await db.transaction("rw", [db.meta, db.sales, db.outbox, db.catalog], async () => {
      const current = (await db.meta.get("nextSeq"))?.value as number | undefined;
      if ((current ?? 1) !== seq) return false;
      await db.meta.put({ key: "nextSeq", value: seq + 1 });
      await db.sales.add(sale);
      await db.outbox.add({ opId: op.opId, deviceSeq: seq, type: op.type, op, state: "pending", attempts: 0, createdAt: op.createdAt });
      for (const a of allocations) {
        const item = await db.catalog.get(a.packId);
        if (!item) continue;
        item.lots = item.lots.map((lot) => (lot.id === a.lotId ? { ...lot, available: lot.available - a.quantity } : lot));
        await db.catalog.put(item);
      }
      return true;
    });
    if (committed) return { sale, change: payment.change, shortfalls };
  }
  throw new SaveError("could not reserve a sequence number; close other MTK tabs and try again");
}
