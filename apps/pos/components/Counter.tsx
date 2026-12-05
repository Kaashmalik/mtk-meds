"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, useAnnounce } from "@/components/ui";
import {
  alternativesFor,
  buildLasaIndex,
  canSwitchToAlternative,
  normaliseAlias,
  confusablePairsInResults,
  displayName,
  formatPKR,
  fromBaseUnits,
  pakistanDate,
  parseQuantity,
  parseRupees,
  priceLine,
  proposeFefo,
  safetyDataStale,
  search,
  type LasaEntry,
  type PricedLine,
  type Tender,
  unitLabel,
} from "@mtk/domain";
import { getMeta, saveSaleLocally, setMeta, type CatalogItem, type LocalSale } from "@mtk/sync";
import { currentRole, saleInProgress, sellCheck, tillDb, type CachedCustomer, type Role, type SellCheck } from "@/lib/till";

interface CartRow {
  key: number;
  item: CatalogItem;
  quantity: Record<string, number>;
  priced: PricedLine;
  batchNote: string;
}

/** Why new sales are paused (or about to be), in plain words. Null = nothing to say. */
function subscriptionNotice(c: SellCheck | null): { tone: "warn" | "block"; text: string } | null {
  if (!c) return null;
  const p = c.payload;
  const keepWorking = "Bills already made still sync; history and exports still work.";
  if (!p) return { tone: "block", text: "This till has not confirmed the pharmacy's subscription yet. Connect once so new sales can start." };
  if (!c.allowed) {
    if (!p.licenceValid) return { tone: "block", text: `New sales are paused: the pharmacy's drug-sale licence on file has lapsed or is missing. ${keepWorking}` };
    if (p.state === "suspended") return { tone: "block", text: `New sales are paused: this pharmacy's account is suspended. ${keepWorking} Contact MTK Meds support.` };
    return { tone: "block", text: `New sales are paused: the subscription has ended. ${keepWorking} Ask the owner to renew — sales resume as soon as payment is recorded.` };
  }
  if (p.state === "grace") return { tone: "warn", text: `Subscription has ended — grace period. New sales stop after ${p.sellUntil}. Ask the owner to renew.` };
  if (p.state === "expiring") return { tone: "warn", text: "Subscription ends soon. Renew to avoid any interruption." };
  return null;
}

const qtyText = (q: Record<string, number>) =>
  Object.entries(q).filter(([, n]) => n > 0).map(([u, n]) => `${n} ${unitLabel(u, n)}`).join(" + ");

function defaultUnit(item: CatalogItem): string {
  const levels = item.conversion.levels;
  return (levels.length > 1 ? levels[1] : levels[0])!.unit;
}

export function Counter({ onSaved }: { onSaved: () => void }) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [lasa, setLasa] = useState<LasaEntry[]>([]);
  const [query, setQuery] = useState("");
  const [qty, setQty] = useState("");
  const [active, setActive] = useState(0);
  const [cart, setCart] = useState<CartRow[]>([]);
  const [notice, setNoticeState] = useState<{ tone: "ok" | "warn" | "block"; text: string } | null>(null);
  const announce = useAnnounce();
  // Every counter message is spoken, even when it repeats ("Added …" for the same pack twice).
  const setNotice = useCallback((n: { tone: "ok" | "warn" | "block"; text: string }) => {
    setNoticeState(n);
    announce(n.text, n.tone === "block" ? "assertive" : "polite");
  }, [announce]);
  const [tenderKind, setTenderKind] = useState<"cash" | "raast_qr" | "credit">("cash");
  const [customers, setCustomers] = useState<CachedCustomer[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [held, setHeld] = useState<CartRow[] | null>(null);
  const [safetyAt, setSafetyAt] = useState<string | null>(null);
  const [received, setReceived] = useState("");
  const [qrVerified, setQrVerified] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [lastSale, setLastSale] = useState<LocalSale | null>(null);
  const [sell, setSell] = useState<SellCheck | null>(null);
  const [role, setRole] = useState<Role>("cashier");
  const [altFor, setAltFor] = useState<CatalogItem | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef(0);
  const today = pakistanDate(new Date());

  const reload = useCallback(async () => {
    const db = tillDb();
    setCatalog(await db.catalog.toArray());
    setLasa((await getMeta<LasaEntry[]>(db, "lasa")) ?? []);
    setCustomers((await getMeta<CachedCustomer[]>(db, "customers")) ?? []);
    setHeld((await getMeta<CartRow[] | null>(db, "heldSale")) ?? null);
    setSafetyAt((await getMeta<string>(db, "safetyAt")) ?? null);
    setSell(await sellCheck());
    setRole(await currentRole());
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  // Re-check each minute: picks up a renewed token from background sync and the date rolling over.
  useEffect(() => {
    const t = window.setInterval(() => void sellCheck().then(setSell), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const lasaIndex = useMemo(() => buildLasaIndex(lasa), [lasa]);
  const result = useMemo(() => search(catalog, query), [catalog, query]);
  const flagged = useMemo(
    () => confusablePairsInResults(result.hits.map((h) => `${h.item.brand}`), lasaIndex),
    [result, lasaIndex],
  );
  const total = cart.reduce((a, r) => a + r.priced.net, 0);
  useEffect(() => { saleInProgress.lines = cart.length; }, [cart.length]);

  // F2 (or "/" outside text fields) focuses search; Alt+P opens payment review.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      // While the payment review is open the page behind is inert: the dialog handles its own keys (Escape).
      if (reviewing) return;
      if (e.key === "F2" || (e.key === "/" && !typing)) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.altKey && e.key.toLowerCase() === "p" && cart.length > 0) {
        e.preventDefault();
        setReviewing(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart.length, reviewing]);

  const stale = safetyDataStale(safetyAt, new Date());

  async function holdSale() {
    if (held) { setNotice({ tone: "warn", text: "A sale is already held. Resume it first." }); return; }
    await setMeta(tillDb(), "heldSale", cart);
    setHeld(cart);
    setCart([]);
    setNotice({ tone: "ok", text: "Sale held. Serve the next customer, then resume." });
  }

  async function resumeSale() {
    if (!held) return;
    if (cart.length > 0) { setNotice({ tone: "warn", text: "Finish or clear the current sale before resuming." }); return; }
    setCart(held);
    await setMeta(tillDb(), "heldSale", null);
    setHeld(null);
  }

  /** "Staff typed X and chose this pack" → alias suggestion for the catalogue steward (best-effort, online only). */
  function suggestAlias(item: CatalogItem, typed: string) {
    const alias = normaliseAlias(typed);
    if (!alias || item.aliases.includes(alias) || item.brand.toLowerCase() === alias) return;
    void fetch("/api/alias", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ packId: item.id, alias }) }).catch(() => undefined);
  }

  function add(item: CatalogItem, typed?: string) {
    if (typed) suggestAlias(item, typed);
    // Subscription auto-off stops NEW sales only; lines can still be added to a sale already started.
    if (cart.length === 0 && !sell?.allowed) {
      const why = subscriptionNotice(sell)?.text ?? "Checking the subscription, try again in a moment.";
      setNotice({ tone: "block", text: `Not added — ${why.charAt(0).toLowerCase()}${why.slice(1)}` });
      return;
    }
    if (stale) {
      setNotice({ tone: "block", text: "Not added — safety data on this till is out of date. Connect and sync before new sales." });
      return;
    }
    if (item.scheduleClass) {
      setNotice({ tone: "block", text: `Not added — ${item.brand} is a scheduled medicine. Use the store's controlled-drug register.` });
      return;
    }
    let quantity: Record<string, number>;
    try {
      quantity = { ...parseQuantity(item.conversion, qty.trim() === "" ? "1" : qty, defaultUnit(item)) };
      const priced = priceLine({ snapshot: { packId: item.id, name: item.brand, strength: item.strength, form: item.form, conversion: item.conversion, packPrice: item.packPrice }, quantity });
      const inCart = cart.filter((r) => r.item.id === item.id).reduce((a, r) => a + r.priced.baseQuantity, 0);
      const fefo = proposeFefo(item.lots, inCart + priced.baseQuantity, today);
      const first = fefo.allocations.at(-1);
      const batchNote = fefo.shortfall > 0
        ? `Stock short by ${fefo.shortfall} — sale allowed, will be reconciled`
        : first ? `Batch ${first.batch} · exp ${first.expiry}` : "No eligible batch";
      setCart((c) => [...c, { key: ++keyRef.current, item, quantity, priced, batchNote }]);
      setNotice({ tone: fefo.shortfall > 0 ? "warn" : "ok", text: `Added ${item.brand} ${item.strength} · ${qtyText(quantity)}` });
      setQuery("");
      setQty("");
      setActive(0);
      searchRef.current?.focus();
    } catch (err) {
      setNotice({ tone: "block", text: `Not added — ${err instanceof Error ? err.message : "check the quantity"}` });
    }
  }

  function onSearchKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, result.hits.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Escape") { setQuery(""); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (result.autoSelect) add(result.autoSelect);
      else if (result.hits.length === 1 && result.hits[0]!.kind !== "fuzzy" && result.hits[0]!.kind !== "phonetic") add(result.hits[0]!.item);
      else if (result.hits[active]) add(result.hits[active]!.item, ["phonetic", "fuzzy"].includes(result.hits[active]!.kind) ? query : undefined);
      else if (query.trim()) setNotice({ tone: "warn", text: "Not added — choose the exact strength and pack." });
    }
  }

  const customer = customers.find((c) => c.id === customerId);

  function tenders(): Tender[] {
    if (tenderKind === "raast_qr") return [{ kind: "raast_qr", amount: total, verified: qrVerified }];
    if (tenderKind === "credit") return [{ kind: "credit", amount: total, customerId }];
    const amount = received.trim() === "" ? total : parseRupees(received);
    return [{ kind: "cash", amount }];
  }

  async function confirmSale() {
    try {
      const saved = await saveSaleLocally(tillDb(), {
        lines: cart.map((r) => ({ packId: r.item.id, quantity: r.quantity })),
        tenders: tenders(),
        ...(tenderKind === "credit" && customer ? { credit: { customerId: customer.id, balance: customer.balance, limit: customer.limit } } : {}),
        today,
      });
      if (tenderKind === "credit" && customer) {
        const next = customers.map((c) => (c.id === customer.id ? { ...c, balance: c.balance + saved.sale.total } : c));
        await setMeta(tillDb(), "customers", next);
      }
      setLastSale(saved.sale);
      setCart([]);
      setReceived("");
      setQrVerified(false);
      setTenderKind("cash"); // never carry a payment method into the next sale
      setCustomerId("");
      setReviewing(false);
      setNotice({
        tone: saved.shortfalls.length ? "warn" : "ok",
        text: `Saved on this device · Sync pending${saved.change > 0 ? ` · Change ${formatPKR(saved.change)}` : ""}${saved.shortfalls.length ? " · Stock shortfall flagged for reconciliation" : ""}`,
      });
      onSaved();
      await reload();
    } catch (err) {
      setNotice({ tone: "block", text: `Not saved — ${err instanceof Error ? err.message : "storage error"}. Nothing was recorded.` });
    }
  }

  const change = (() => {
    try { return tenderKind === "cash" && received.trim() ? parseRupees(received) - total : 0; } catch { return 0; }
  })();

  return (
    <div className="counter">
      <section className="panel search-panel" aria-labelledby="search-label">
        <div className="search-row">
          <div className="field grow">
            <label id="search-label" htmlFor="search">Scan or search by name, strength or code <kbd>F2</kbd></label>
            <input id="search" ref={searchRef} autoFocus autoComplete="off" spellCheck={false} value={query}
              onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onSearchKey}
              aria-controls="results" aria-activedescendant={result.hits[active] ? `hit-${active}` : undefined} />
          </div>
          <div className="field qty">
            <label htmlFor="qty">Qty <span className="muted">e.g. 1b 2s 3t</span></label>
            <input id="qty" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="1 strip" autoComplete="off"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); searchRef.current?.focus(); } }} />
          </div>
        </div>
        {(() => { const n = subscriptionNotice(sell); return n && <p className={`notice ${n.tone}`} role={n.tone === "block" ? "alert" : "status"}>{n.text}</p>; })()}
        {stale && <p className="notice block" role="alert">Safety data is out of date (last checked {safetyAt ? new Date(safetyAt).toLocaleString("en-PK") : "never"}). New sales are paused until the till syncs.</p>}
        {notice && <p className={`notice ${notice.tone}`}>{notice.text}</p>}
        <ul id="results" className="results" role="listbox" aria-label="Matching packs">
          {result.hits.map((h, i) => {
            const name = displayName(h.item.brand, lasaIndex);
            const usable = h.item.lots.filter((l) => l.status === "eligible" && l.expiry >= today).reduce((a, l) => a + l.available, 0);
            return (
              <li key={h.item.id} id={`hit-${i}`} role="option" aria-selected={i === active}>
                <button type="button" className={`hit ${i === active ? "active" : ""}`} onClick={() => add(h.item, h.kind === "phonetic" || h.kind === "fuzzy" ? query : undefined)} disabled={!!h.item.scheduleClass}>
                  <span className="hit-name">{name.text} <strong className="strength">{h.item.strength}</strong> <span className="muted">{h.item.form}</span></span>
                  <span className="hit-meta">
                    {flagged.has(h.item.brand) && <span className="pill warn">▲ Check name and strength</span>}
                    {h.item.scheduleClass && <span className="pill block">⛔ Scheduled — not sold in MTK yet</span>}
                    {(h.kind === "phonetic" || h.kind === "fuzzy") && <span className="pill neutral">Did you mean?</span>}
                    <span className="muted">{usable} {unitLabel(h.item.conversion.levels.at(-1)!.unit, usable)}</span>
                    <span>{formatPKR(h.item.packPrice)} / {h.item.conversion.levels[0]!.unit}</span>
                  </span>
                </button>
                <button type="button" className="btn small ghost" aria-label={`Alternatives to ${h.item.brand} ${h.item.strength}`}
                  onClick={() => setAltFor(altFor?.id === h.item.id ? null : h.item)}>Alternatives</button>
                {altFor?.id === h.item.id && (
                  <div className="panel pad" role="region" aria-label="Alternatives">
                    <p className="muted">Same medicine, strength and form, in stock. {canSwitchToAlternative(role) ? "Your decision as pharmacist." : "Only the pharmacist can switch the patient to an alternative."}</p>
                    <ul className="list">
                      {alternativesFor(h.item, catalog, today).map((a) => (
                        <li key={a.id}><span>{a.brand} <strong>{a.strength}</strong> {a.form} · {formatPKR(a.packPrice)} / {a.conversion.levels[0]!.unit}</span>
                          {canSwitchToAlternative(role)
                            ? <button type="button" className="btn small" onClick={() => { setAltFor(null); add(a); }}>Use this</button>
                            : <span className="pill neutral">Ask the pharmacist</span>}</li>
                      ))}
                      {alternativesFor(h.item, catalog, today).length === 0 && <li className="muted">No in-stock alternative with the same strength and form.</li>}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
          {query && result.hits.length === 0 && <li className="muted empty">No match. Try the salt name, strength, or scan the barcode.</li>}
        </ul>
      </section>

      <section className="panel cart-panel" aria-labelledby="cart-heading">
        <h2 id="cart-heading">Current sale</h2>
        {cart.length === 0 ? <p className="muted empty">Scan or search to add items.</p> : (
          <table className="cart">
            <thead><tr><th>Item</th><th>Qty</th><th>Batch</th><th className="num">Amount</th><th><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>
              {cart.map((r) => (
                <tr key={r.key}>
                  <td>{displayName(r.item.brand, lasaIndex).text} <strong className="strength">{r.item.strength}</strong><br /><span className="muted">{r.item.form}</span></td>
                  <td>{qtyText(r.quantity)}<br /><span className="muted">= {r.priced.baseQuantity} {unitLabel(r.item.conversion.levels.at(-1)!.unit, r.priced.baseQuantity)}</span></td>
                  <td className="muted">{r.batchNote}</td>
                  <td className="num">{formatPKR(r.priced.net)}</td>
                  <td><button type="button" className="btn small ghost" aria-label={`Remove ${r.item.brand}`} onClick={() => setCart((c) => c.filter((x) => x.key !== r.key))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="totals">
          <span>Total</span>
          <strong className="total">{formatPKR(total)}</strong>
        </div>
        <button type="button" className="btn primary full" disabled={cart.length === 0} onClick={() => setReviewing(true)}>
          Review payment <kbd>Alt+P</kbd>
        </button>
        <div className="row2">
          <button type="button" className="btn" disabled={cart.length === 0} onClick={() => void holdSale()}>Hold sale</button>
          <button type="button" className="btn" disabled={!held} onClick={() => void resumeSale()}>
            {held ? `Resume held (${held.length})` : "No held sale"}
          </button>
        </div>
        {lastSale && (
          <button type="button" className="btn full" onClick={() => window.print()}>Print last receipt</button>
        )}
      </section>

      <Dialog open={reviewing} title={<>Review payment · {formatPKR(total)}</>} describedBy="review-hint"
        onClose={() => setReviewing(false)}
        returnFocus={() => searchRef.current}
        actions={<>
          <button type="button" className="btn" onClick={() => setReviewing(false)}>Back to sale</button>
          <button type="button" className="btn primary" onClick={() => void confirmSale()}
            disabled={change < 0 || (tenderKind === "credit" && (!customer || customer.balance + total > customer.limit))}>Confirm and save</button>
        </>}>
            <p className="muted" id="review-hint">Check the actual packs and strengths before confirming.</p>
            <fieldset className="tenders">
              <legend>Payment method</legend>
              <label><input type="radio" name="tender" checked={tenderKind === "cash"} onChange={() => setTenderKind("cash")} /> Cash</label>
              <label><input type="radio" name="tender" checked={tenderKind === "raast_qr"} onChange={() => setTenderKind("raast_qr")} /> Raast QR</label>
              <label><input type="radio" name="tender" checked={tenderKind === "credit"} onChange={() => setTenderKind("credit")} /> Khata (credit)</label>
            </fieldset>
            {tenderKind === "credit" ? (
              <div className="field">
                <label htmlFor="customer">Customer account</label>
                <select id="customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                  <option value="">Choose customer…</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name} · owes {formatPKR(c.balance)} · limit {formatPKR(c.limit)}</option>)}
                </select>
                {customer && customer.balance + total > customer.limit && (
                  <p className="notice block" role="alert">Over the credit limit by {formatPKR(customer.balance + total - customer.limit)}. Ask the owner to raise the limit.</p>
                )}
              </div>
            ) : tenderKind === "cash" ? (
              <div className="field">
                <label htmlFor="received">Cash received (PKR)</label>
                <input id="received" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} placeholder={(total / 100).toFixed(2)} data-autofocus />
                {change > 0 && <p className="notice ok">Change due: <strong>{formatPKR(change)}</strong></p>}
                {change < 0 && <p className="notice block" role="alert">Short by {formatPKR(-change)}</p>}
              </div>
            ) : (
              <label className="check">
                <input type="checkbox" checked={qrVerified} onChange={(e) => setQrVerified(e.target.checked)} />
                I can see <strong>{formatPKR(total)}</strong> received in the banking app. (Leave unticked to verify at shift close.)
              </label>
            )}
      </Dialog>

      {lastSale && (
        <section className="receipt print-only" aria-label="Receipt">
          <h2>Demo Pharmacy</h2>
          <p>{new Date(lastSale.createdAt).toLocaleString("en-PK")}</p>
          <p>Bill #{lastSale.deviceSeq} · {lastSale.opId.slice(0, 8)}</p>
          <table>
            <tbody>
              {(lastSale.payload.lines as PricedLine[]).map((l, i) => (
                <tr key={i}><td>{l.snapshot.name} {l.snapshot.strength}<br />{qtyText(fromBaseUnits(l.snapshot.conversion, l.baseQuantity))}</td><td className="num">{formatPKR(l.net)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="num"><strong>Total {formatPKR(lastSale.total)}</strong></p>
          <p>Register a complaint / شکایت درج کریں: ask at the counter or use Help in the MTK app.</p>
        </section>
      )}
    </div>
  );
}
