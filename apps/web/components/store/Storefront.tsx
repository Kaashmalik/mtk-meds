"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { addToCart, sum, type CartLine } from "@mtk/domain";
import type { CategoryId, Listing } from "@/lib/catalogue";
import { rs } from "@/lib/catalogue";
import { SHOP, fmtTime } from "@/lib/shop";
import { SITE } from "@/lib/site";

const BRANCH = "hadi-jhugiwala";
const CART_KEY = "hmh-cart-v1";

interface Cat { id: CategoryId; name: string; urdu: string; src: string; alt: string; group: "otc" | "rx" | "health" }
interface Img { src: string; alt: string; credit: string }
interface Props { items: Listing[]; categories: Cat[]; images: Record<string, Img>; consentTemplate: string }

const GROUPS: { id: Cat["group"]; name: string }[] = [
  { id: "otc", name: "Over the counter" },
  { id: "rx", name: "Prescription medicines" },
  { id: "health", name: "Health and wellness" },
];

function Placeholder({ children, why }: { children: React.ReactNode; why: string }) {
  return <span className="ph" title={`Placeholder: ${why}`}>{children}</span>;
}

/** Pakistan time without relying on the viewer's clock zone. */
function pkt(now: Date) {
  const t = new Date(now.getTime() + (now.getTimezoneOffset() + 300) * 60_000);
  return { day: t.getDay(), min: t.getHours() * 60 + t.getMinutes() };
}

export function Storefront({ items, categories, images, consentTemplate }: Props) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<CategoryId | "">("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [mega, setMega] = useState(false);
  const [rxFor, setRxFor] = useState<Listing | null>(null);
  const [rxSent, setRxSent] = useState<string | null>(null);
  const [reserved, setReserved] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const resultsRef = useRef<HTMLElement>(null);

  const [restored, setRestored] = useState(false);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    try {
      const raw = localStorage.getItem(CART_KEY);
      const saved = raw ? (JSON.parse(raw) as CartLine[]) : [];
      // Drop anything no longer listed (delisted, became controlled, or from another shop).
      setCart(Array.isArray(saved) ? saved.filter((l) => l.branchId === BRANCH && items.some((i) => i.id === l.packId)) : []);
    } catch { /* private mode or bad data: the cart lasts for this visit only */ }
    setRestored(true);
    return () => clearInterval(t);
  }, [items]);
  // Save only after the saved cart has been read, or the first render's empty cart would overwrite it.
  useEffect(() => { if (!restored) return; try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* ignore */ } }, [cart, restored]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setDrawer(false); setMega(false); setRxFor(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const query = q.trim().toLowerCase();
  const filtering = query.length > 0 || cat !== "";
  const results = items.filter((i) => (!cat || i.category === cat) && (!query || `${i.name} ${i.generic} ${i.form} ${i.maker}`.toLowerCase().includes(query)));
  const lines = cart.map((c) => ({ ...c, item: byId.get(c.packId)! })).filter((l) => l.item);
  const count = sum(lines.map((l) => l.packs));
  const total = sum(lines.map((l) => l.item.pricePaisa * l.packs));
  const saving = sum(lines.map((l) => (l.item.mrpPaisa - l.item.pricePaisa) * l.packs));

  const status = (() => {
    if (!now) return null;
    const { day, min } = pkt(now);
    const [, open, close] = SHOP.hours.days[day]!;
    if (min >= open && min < close) return { open: true, text: `Open now, until ${fmtTime(close)}` };
    const next = min < open ? SHOP.hours.days[day]! : SHOP.hours.days[(day + 1) % 7]!;
    return { open: false, text: `Closed, opens ${min < open ? "" : "tomorrow "}${fmtTime(next[1])}` };
  })();
  const today = now ? pkt(now).day : -1;

  function add(item: Listing, packs = 1) {
    try {
      setCart((c) => addToCart(c, { packId: item.id, branchId: BRANCH, packs }).cart);
      setToast(`Added ${item.name}`);
    } catch (e) { setToast(e instanceof Error ? `Not added: ${e.message}` : "Not added"); }
  }
  function setPacks(id: string, packs: number) {
    setCart((c) => (packs <= 0 ? c.filter((l) => l.packId !== id) : c.map((l) => (l.packId === id ? { ...l, packs: Math.min(20, packs) } : l))));
  }
  function pick(c: CategoryId | "") {
    setCat(c); setMega(false);
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function search(e: React.FormEvent) {
    e.preventDefault();
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const card = (i: Listing) => {
    const inCart = cart.find((c) => c.packId === i.id);
    const pct = i.mrpPaisa > i.pricePaisa ? Math.round(((i.mrpPaisa - i.pricePaisa) / i.mrpPaisa) * 100) : 0;
    return (
      <li key={i.id}>
        <article className="p" aria-label={i.name}>
          <div className="ph-img">
            <Image src={images[i.image]!.src} alt={`${images[i.image]!.alt} (photo of the product type)`} fill sizes="(max-width: 560px) 50vw, 240px" />
            <div className="tags">
              {pct > 0 && <span className="tag-off">{pct}% off</span>}
              {i.rx && <span className="tag-rx">Rx</span>}
            </div>
          </div>
          <div className="body">
            <h3>{i.brand} <b>{i.strength}</b></h3>
            {i.generic && <p className="gen">{i.generic}, {i.form}</p>}
            <p className="pack">{i.packLabel}</p>
            <div className="price">
              {i.rx ? <span className="now">{i.price}</span> : <span className="now">{i.price}</span>}
              {pct > 0 && <s>{i.mrp}</s>}
              {i.perUnit && <span className="unit">{i.perUnit}</span>}
            </div>
            <p className={`stock ${i.available ? "" : "out"}`}>{i.stockLabel}</p>
            <div className="act">
              {i.rx ? (
                <button type="button" className="rxbtn" onClick={() => { setRxSent(null); setRxFor(i); }} disabled={!i.available}>Send prescription</button>
              ) : inCart ? (
                <div className="stepper" role="group" aria-label={`Quantity of ${i.name}`}>
                  <button type="button" aria-label="One less" onClick={() => setPacks(i.id, inCart.packs - 1)}>−</button>
                  <output aria-live="polite">{inCart.packs}</output>
                  <button type="button" aria-label="One more" onClick={() => setPacks(i.id, inCart.packs + 1)}>+</button>
                </div>
              ) : (
                <button type="button" className="addbtn" disabled={!i.available} onClick={() => add(i)}>{i.available ? "Add to order" : "Out of stock"}</button>
              )}
            </div>
          </div>
        </article>
      </li>
    );
  };

  const grid = (list: Listing[]) => <ul className="grid">{list.map(card)}</ul>;
  const ofCat = (c: CategoryId) => items.filter((i) => i.category === c);

  return (
    <>
      <a className="skip" href="#shop">Skip to products</a>
      <div className="demo-note" role="note">
        <div className="wrap">
          <span>Showcase storefront running on <Link href="/">MTK Meds</Link>. Brands are fictional, photos show the product type, and <span className="ph">dotted</span> details are placeholders to confirm with the shop.</span>
        </div>
      </div>

      <div className="util">
        <div className="wrap">
          <span><Placeholder why="licence number and verification date not yet confirmed">{SHOP.licence.value}</Placeholder></span>
          <span>
            {status ? <span className={status.open ? "open" : "closed"}>{status.text}</span> : <span>Opening hours below</span>}
            {" "}· Collect from the counter in {SHOP.town}
          </span>
          <span>WhatsApp <a href={`https://wa.me/${SHOP.whatsappIntl}`}><bdi className="ltr">{SHOP.whatsapp.value}</bdi></a></span>
        </div>
      </div>

      <header className="shophead">
        <div className="wrap">
          <a className="logo" href="#top" aria-label={`${SHOP.name} home`}>
            <span className="seal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="#fff" /></svg></span>
            <span><strong>{SHOP.name}</strong><span className="ur" lang="ur">{SHOP.urdu}، {SHOP.town === "Jhugiwala" ? "جھگی والا" : SHOP.town}</span></span>
          </a>
          <form className="searchbar" role="search" onSubmit={search}>
            <label className="sr-only" htmlFor="cat">Category</label>
            <select id="cat" value={cat} onChange={(e) => setCat(e.target.value as CategoryId | "")}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label className="sr-only" htmlFor="q">Search medicines</label>
            <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by medicine or salt, e.g. paracetamol" autoComplete="off" />
            <button type="submit"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>Search</button>
          </form>
          <button type="button" className="cartbtn" onClick={() => setDrawer(true)} aria-label={`Your order: ${count} item${count === 1 ? "" : "s"}, ${rs(total)}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 7h14l-1.5 12h-11z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
            <span className="n">{count}</span>
            <span><small>Your order</small>{rs(total)}</span>
          </button>
        </div>
      </header>

      <nav className="catbar" aria-label="Categories" style={{ position: "relative" }}>
        <div className="wrap">
          <button type="button" className="all" aria-expanded={mega} aria-controls="mega" onClick={() => setMega((m) => !m)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
            All categories
          </button>
          {categories.slice(0, 8).map((c) => (
            <button type="button" key={c.id} className="quick" aria-pressed={cat === c.id} onClick={() => pick(cat === c.id ? "" : c.id)}>{c.name}</button>
          ))}
        </div>
        {mega && (
          <div className="mega" id="mega">
            <div className="wrap">
              {GROUPS.map((g) => (
                <div key={g.id}>
                  <h3>{g.name}</h3>
                  <ul>
                    {categories.filter((c) => c.group === g.id).map((c) => (
                      <li key={c.id}><button type="button" onClick={() => pick(c.id)}><Image src={c.src} alt="" width={44} height={44} />{c.name}<span className="ur" lang="ur">{c.urdu}</span></button></li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </nav>

      <main id="top">
        <section className="banners" aria-label="Offers">
          <div className="wrap">
            <div className="banner">
              <Image src={images["pills-blister"]!.src} alt="" fill priority sizes="(max-width: 900px) 100vw, 830px" />
              <div className="in">
                <span className="off"><big>14%</big> off every medicine</span>
                <h1>Your {SHOP.town} chemist, ready when you arrive</h1>
                <p>Order here, and we pack it while you&apos;re on the way. Every medicine is 14% below the printed price, every day.</p>
                <a className="bbtn mari" href="#shop">Start your order</a>
              </div>
            </div>
            <div className="side">
              <div className="banner">
                <Image src={images["bp-monitor"]!.src} alt="" fill sizes="(max-width: 900px) 50vw, 420px" />
                <div className="in"><h2>Check blood pressure at home</h2><button type="button" className="bbtn" onClick={() => pick("devices")}>Health devices</button></div>
              </div>
              <div className="banner">
                <Image src={images["health-worker"]!.src} alt="" fill sizes="(max-width: 900px) 50vw, 420px" />
                <div className="in"><h2>Have a prescription?</h2><a className="bbtn" href="#rx">How it works</a></div>
              </div>
            </div>
          </div>
        </section>

        <section className="promises" aria-label="How ordering works">
          <div className="wrap">
            <ul>
              <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 10h18l-2-6H5z" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg><span><b>Collect from the shop</b>Packed and held for {SHOP.holdMinutes} minutes</span></li>
              <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></svg><span><b>Licensed pharmacy</b>Checked by MTK Meds before listing</span></li>
              <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg><span><b>Prescription medicines</b>Quoted by the shop&apos;s pharmacist</span></li>
              <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></svg><span><b>Pay at the counter</b>Cash or Raast QR when you collect</span></li>
            </ul>
          </div>
        </section>

        <section className="block" id="shop" ref={resultsRef} aria-labelledby="results-h" style={{ scrollMarginTop: 120 }}>
          <div className="wrap">
            {filtering ? (
              <>
                <div className="block-head">
                  <h2 id="results-h">{cat ? categories.find((c) => c.id === cat)!.name : "Search results"}{query && <> for &ldquo;{q.trim()}&rdquo;</>}</h2>
                  <button type="button" onClick={() => { setQ(""); setCat(""); }}>Clear</button>
                </div>
                <p className="sr-only" aria-live="polite">{results.length} products found</p>
                {results.length ? grid(results) : (
                  <div className="empty">
                    <p><b>Nothing on the shelf matches that.</b></p>
                    <p className="muted">Try the salt name, such as paracetamol, or ask us on WhatsApp <bdi className="ltr">{SHOP.whatsapp.value}</bdi>. Controlled medicines are only sold at the counter.</p>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="block-head"><h2 id="results-h">Shop by category</h2></div>
                <ul className="cats">
                  {categories.map((c) => (
                    <li key={c.id}><button type="button" onClick={() => pick(c.id)}><Image src={c.src} alt="" width={280} height={210} sizes="160px" /><span>{c.name}</span><span className="ur" lang="ur">{c.urdu}</span></button></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        {!filtering && (
          <>
            <section className="block" aria-labelledby="trend-h">
              <div className="wrap">
                <div className="block-head"><h2 id="trend-h">Popular this week</h2></div>
                {grid(items.filter((i) => i.trending))}
              </div>
            </section>

            <section className="block" id="rx" aria-labelledby="rx-h">
              <div className="wrap">
                <div className="rxband">
                  <Image src={images["health-worker"]!.src} alt={images["health-worker"]!.alt} width={1024} height={683} sizes="(max-width: 820px) 100vw, 520px" />
                  <div className="in">
                    <h2 id="rx-h">Prescription medicines, checked by our pharmacist</h2>
                    <p>Medicines marked Rx need your doctor&apos;s prescription. Nothing is charged until you accept the quote.</p>
                    <ol>
                      <li><b>Send your prescription</b>A clear photo, shared only with {SHOP.name}, only for this order.</li>
                      <li><b>Get a quote</b>Our pharmacist checks it and confirms the exact packs and price.</li>
                      <li><b>Accept and collect</b>We hold the stock for you. Bring the original prescription.</li>
                    </ol>
                    <button type="button" className="bbtn" onClick={() => pick("antibiotics")}>See prescription medicines</button>
                  </div>
                </div>
              </div>
            </section>

            <section className="block" aria-labelledby="vit-h">
              <div className="wrap">
                <div className="block-head"><h2 id="vit-h">Vitamins and supplements</h2><button type="button" onClick={() => pick("vitamins")}>View all</button></div>
                {grid(ofCat("vitamins"))}
              </div>
            </section>

            <section className="block" aria-labelledby="dev-h">
              <div className="wrap">
                <div className="block-head"><h2 id="dev-h">Health devices</h2><button type="button" onClick={() => pick("devices")}>View all</button></div>
                {grid(ofCat("devices"))}
              </div>
            </section>
          </>
        )}

        <section className="block" id="visit" aria-labelledby="visit-h">
          <div className="wrap shopinfo">
            <div className="panel">
              <h3 id="visit-h">Visit {SHOP.name}</h3>
              <dl className="facts-list">
                <dt>Address</dt><dd><Placeholder why="exact address to confirm">{SHOP.address.value}</Placeholder></dd>
                <dt>Owner</dt><dd>{SHOP.owner.value}</dd>
                <dt>WhatsApp</dt><dd><a href={`https://wa.me/${SHOP.whatsappIntl}`}><bdi className="ltr">{SHOP.whatsapp.value}</bdi></a></dd>
                <dt>Licence</dt><dd><Placeholder why="licence number to confirm">{SHOP.licence.value}</Placeholder></dd>
                <dt>Verified</dt><dd><Placeholder why="MTK verification not done yet">{SHOP.licenceVerifiedOn.value}</Placeholder></dd>
                <dt>Pharmacist</dt><dd><Placeholder why="pharmacist name and hours to confirm">{SHOP.pharmacist.value}</Placeholder></dd>
              </dl>
              <figure className="shopphoto">
                <Image src={images["pharmacy-shelves"]!.src} alt={images["pharmacy-shelves"]!.alt} width={1024} height={683} sizes="(max-width: 860px) 100vw, 700px" />
                <figcaption>Stock photo, not the shop. {images["pharmacy-shelves"]!.credit}</figcaption>
              </figure>
            </div>
            <div className="panel">
              <h3>Opening hours <Placeholder why="hours to confirm with the shop">(to confirm)</Placeholder></h3>
              <div className="hours">
                {SHOP.hours.days.map(([d, o, c], i) => (
                  <span key={d} style={{ display: "contents" }}>
                    <span className={i === today ? "today" : ""}>{d}</span>
                    <span className={i === today ? "today" : ""}>{fmtTime(o)} – {fmtTime(c)}</span>
                  </span>
                ))}
              </div>
              <p className="note" style={{ marginTop: 14 }}>Orders placed after closing are packed when the shop opens. Online orders stop automatically if the shop&apos;s till has not checked in for 24 hours.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="shopfoot">
        <div className="wrap">
          <div>
            <h4>{SHOP.name}</h4>
            <p>Medicines and health products for {SHOP.town}, collected from our counter.</p>
            <p style={{ marginTop: 10 }}>Something wrong with an order or a medicine? <a href={`${SITE.posUrl}/market/complaint`} style={{ fontWeight: 700 }}>Report it to MTK Meds</a>, even without an account. English or Urdu.</p>
          </div>
          <div>
            <h4>Shop</h4>
            <ul>
              <li><a href="#shop">Categories</a></li>
              <li><a href="#rx">Prescriptions</a></li>
              <li><a href="#visit">Hours and address</a></li>
            </ul>
          </div>
          <div>
            <h4>Powered by</h4>
            <ul>
              <li><Link href="/">MTK Meds</Link></li>
              <li><Link href="/credits">Photo credits</Link></li>
            </ul>
          </div>
        </div>
        <div className="wrap base">
          <p>Prices are the shop&apos;s own and include the 14% medicine discount; devices and baby care are at the printed price. Illustrative showcase prices.</p>
          <p>This page does not give medical advice. Ask the pharmacist before starting a new medicine.</p>
        </div>
      </footer>

      {count > 0 && !drawer && (
        <button type="button" className="cartbtn floatcart" onClick={() => setDrawer(true)}><span className="n">{count}</span>{rs(total)}</button>
      )}

      {drawer && (
        <>
          <div className="scrim" onClick={() => setDrawer(false)} />
          <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="cart-h">
            <header><h2 id="cart-h">{reserved ? "Order reserved" : "Your order"}</h2><button type="button" className="x" aria-label="Close" onClick={() => setDrawer(false)}>×</button></header>
            {reserved ? (
              <div className="lines" style={{ paddingBlock: 20 }}>
                <p>Show this number at the counter in {SHOP.town}:</p>
                <p className="code" style={{ margin: "10px 0 16px" }}>{reserved}</p>
                <p className="note">We hold your items for {SHOP.holdMinutes} minutes. Pay by cash or Raast QR when you collect. This is a showcase: no real order was placed.</p>
                <button type="button" className="bigbtn" style={{ width: "100%", marginTop: 20 }} onClick={() => { setReserved(null); setDrawer(false); }}>Done</button>
              </div>
            ) : lines.length === 0 ? (
              <div className="lines" style={{ paddingBlock: 20 }}>
                <p><b>Your order is empty.</b></p>
                <p className="note" style={{ marginTop: 6 }}>Add medicines from the shelves, or send a prescription for Rx items.</p>
                <button type="button" className="bigbtn ghost" style={{ width: "100%", marginTop: 20 }} onClick={() => setDrawer(false)}>Browse the shop</button>
              </div>
            ) : (
              <>
                <ul className="lines">
                  {lines.map((l) => (
                    <li key={l.packId}>
                      <Image src={images[l.item.image]!.src} alt="" width={56} height={56} />
                      <span><b>{l.item.name}</b><small>{l.item.packLabel} · {l.item.price} each</small></span>
                      <span className="stepper" role="group" aria-label={`Quantity of ${l.item.name}`}>
                        <button type="button" aria-label="One less" onClick={() => setPacks(l.packId, l.packs - 1)}>−</button>
                        <output>{l.packs}</output>
                        <button type="button" aria-label="One more" onClick={() => setPacks(l.packId, l.packs + 1)}>+</button>
                      </span>
                    </li>
                  ))}
                </ul>
                <footer>
                  <div className="sum"><span>Printed price</span><span>{rs(total + saving)}</span></div>
                  {saving > 0 && <div className="sum save"><span>You save</span><span>{rs(saving)}</span></div>}
                  <div className="sum total"><span>To pay at collection</span><span>{rs(total)}</span></div>
                  <button type="button" className="bigbtn" onClick={() => { setReserved(`HMH-${String(Math.floor(1000 + Math.random() * 9000))}`); setCart([]); }}>Reserve for collection</button>
                  <p className="note">One shop per order. Stock is held when you reserve; if something runs out, the shop calls you before you come.</p>
                </footer>
              </>
            )}
          </aside>
        </>
      )}

      {rxFor && (
        <>
          <div className="scrim" onClick={() => setRxFor(null)} />
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="rxd-h">
            {rxSent ? (
              <>
                <h2 id="rxd-h">Prescription sent</h2>
                <p>Order <b>{rxSent}</b> is waiting for the pharmacist&apos;s quote for {rxFor.name}. You&apos;ll get a WhatsApp message when it&apos;s ready.</p>
                <p className="note" style={{ marginTop: 10 }}>Showcase only: nothing was uploaded.</p>
                <div className="row"><button type="button" className="bigbtn" onClick={() => setRxFor(null)}>Done</button></div>
              </>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); setRxSent(`HMH-${String(Math.floor(1000 + Math.random() * 9000))}`); }}>
                <h2 id="rxd-h">Send a prescription for {rxFor.name}</h2>
                <p className="note">{rxFor.packLabel}. Our pharmacist confirms the exact pack and price before anything is held.</p>
                <label>Photo of the prescription<input type="file" accept="image/jpeg,image/png,application/pdf" required /></label>
                <label>Your mobile number<input type="tel" inputMode="tel" placeholder="03xx-xxxxxxx" required pattern="[0-9+\-\s]{10,16}" /></label>
                <label className="check"><input type="checkbox" required /> <span>{consentTemplate.replace("{order}", "this one")}</span></label>
                <div className="row">
                  <button type="button" className="bigbtn ghost" onClick={() => setRxFor(null)}>Cancel</button>
                  <button type="submit" className="bigbtn">Send for a quote</button>
                </div>
              </form>
            )}
          </div>
        </>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
