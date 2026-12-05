import Image from "next/image";
import Link from "next/link";
import { formatPKR, khataReminderText, sum } from "@mtk/domain";
import { DemoForm } from "@/components/DemoForm";
import { credit } from "@/lib/credits";
import { FOUNDER, PLANS } from "@/lib/site";

/** The sale rung up on the demo till for the hero screenshot (same lines, batches and totals). */
const SALE = [
  { name: "Paracil 500 mg tablet", qty: "1 box = 100 tablets", batch: "B1-LATE", exp: "06/2028", paisa: 30_000 },
  { name: "Ibufen 400 mg tablet", qty: "2 strips = 20 tablets", batch: "B4-SOON", exp: "01/2027", paisa: 12_000 },
  { name: "ORS Sachet 20.5 g", qty: "5 sachets", batch: "B7-SOON", exp: "01/2027", paisa: 40_000 },
  { name: "glipiZIDE Demo 5 mg", qty: "1 strip = 10 tablets", batch: "B5-SOON", exp: "01/2027", paisa: 7_333 },
];

const KHATA = [
  { date: "02 Dec", what: "Bill 1041", debit: 64_000, credit: 0 },
  { date: "05 Dec", what: "Bill 1077", debit: 12_500, credit: 0 },
  { date: "09 Dec", what: "Paid, cash", debit: 0, credit: 50_000 },
  { date: "14 Dec", what: "Bill 1132", debit: 22_000, credit: 0 },
];

const FAQ = [
  {
    q: "What happens when the internet goes down?",
    a: "The counter keeps billing. Each bill is saved on the till first and sent once the connection returns, with a unique ID so the server records it exactly once. The bar at the top always shows how many bills are waiting.",
    ur: "انٹرنیٹ بند ہو تو بھی بلنگ جاری رہتی ہے۔ ہر بل پہلے کاؤنٹر پر محفوظ ہوتا ہے اور کنکشن آنے پر ایک ہی بار سرور پر جاتا ہے۔",
  },
  {
    q: "Can I sell loose strips and tablets?",
    a: "Yes. Type 1b 2s 3t for one box, two strips and three tablets. Prices come from the pack price, and returns give back exactly what was charged.",
    ur: "جی ہاں۔ ڈبہ، پتہ اور گولی الگ الگ بیچیں۔ قیمت پیک کی قیمت سے خود بنتی ہے۔",
  },
  {
    q: "Which computer and printer do I need?",
    a: "A Windows PC with Chrome or Edge, a USB barcode scanner and an 80 mm receipt printer. We certify one kit for the pilot and tell you exactly what to buy.",
    ur: "ونڈوز کمپیوٹر، یو ایس بی بارکوڈ اسکینر اور 80 ملی میٹر رسید پرنٹر کافی ہے۔",
  },
  {
    q: "Can you move my old stock list in?",
    a: "Yes. Send your stock as Excel or CSV in our template. We show a preview with duplicates and errors before anything is saved, and the owner and pharmacist sign off the opening stock.",
    ur: "جی ہاں۔ پرانا اسٹاک ایکسل میں بھیجیں، محفوظ کرنے سے پہلے آپ کو پوری فہرست دکھائی جاتی ہے۔",
  },
  {
    q: "Do you handle FBR invoicing?",
    a: "Not yet. For now MTK Meds is for pharmacies that are not Tier-1 retailers, or that keep their existing FBR point of sale alongside it. We will add FBR integration before onboarding Tier-1 stores.",
    ur: "ابھی نہیں۔ ٹیئر ون دکانیں اپنا موجودہ ایف بی آر سسٹم ساتھ رکھ سکتی ہیں۔",
  },
  {
    q: "What if I stop paying?",
    a: "Your records are never locked. After the grace period new sales stop, but bills already made still sync, and you can always export everything.",
    ur: "آپ کا ریکارڈ کبھی بند نہیں ہوتا۔ ادائیگی رکنے پر نئی سیل رکتی ہے مگر پرانے بل اور ایکسپورٹ چلتے رہتے ہیں۔",
  },
];

export default function Home() {
  const total = sum(SALE.map((l) => l.paisa));
  let running = 0;
  const reminder = khataReminderText({ customerName: "Shahmeer Shakir", pharmacy: "Al-Shifa Pharmacy", balancePaisa: sum(KHATA.map((k) => k.debit - k.credit)) });

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <h1>Every strip, batch and bill accounted for.</h1>
            <p className="lede">MTK Meds runs the counter, the stock room and the khata of a Pakistani pharmacy, and keeps billing when the internet drops.</p>
            <div className="btn-row">
              <Link className="btn btn-primary" href="#demo">Book a demo at your shop</Link>
              <Link className="btn btn-line" href="/hadi-medical-hall">See a pharmacy storefront</Link>
            </div>
            <p className="hero-note">This is the real MTK Meds counter, with a sale rung up on our demo pharmacy.</p>
          </div>
          <div className="hero-stage">
            <div className="till">
              <Image src="/images/app/counter-sale.png" alt="MTK Meds counter with four items: each line shows pack, units, batch and expiry, total PKR 893.33" width={1440} height={900} priority sizes="(max-width: 900px) 100vw, 700px" />
            </div>
            <div className="receipt-slot" aria-hidden="true">
              <div className="receipt">
                <p className="c b">DEMO PHARMACY</p>
                <p className="c">Main Branch, Lahore</p>
                <p className="c">Bill 1093 · Till 1 · 18:42</p>
                <hr />
                {SALE.map((l) => (
                  <div className="ln" key={l.batch}>
                    <span>{l.name}</span><span>{(l.paisa / 100).toFixed(2)}</span>
                    <span className="sub">{l.qty} · B {l.batch} · EXP {l.exp}</span>
                  </div>
                ))}
                <hr />
                <div className="ln tot"><span>TOTAL</span><span>{formatPKR(total)}</span></div>
                <div className="ln"><span>Cash</span><span>{formatPKR(100_000)}</span></div>
                <div className="ln"><span>Change</span><span>{formatPKR(100_000 - total)}</span></div>
                <hr />
                <p className="c">Saved on till · synced 18:42</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="facts" aria-label="What the system enforces">
        <div className="wrap">
          <ul>
            <li><b>Zero lost bills</b>Every bill is saved on the till before the screen clears, then posted once.</li>
            <li><b>Oldest expiry first</b>Batches are picked first-expiry-first. Expired and recalled stock cannot be sold.</li>
            <li><b>Box, strip, tablet</b>Sell any unit. The price comes from the pack price, to the paisa.</li>
            <li><b>English and Urdu</b>Complaints, reminders and receipts in both languages.</li>
          </ul>
        </div>
      </section>

      <figure className="band">
        <Image src="/images/photos/pharmacist-counter.jpg" alt="Pharmacist serving customers across a pharmacy counter" fill sizes="100vw" />
        <div className="wrap">
          <blockquote>Built for the counter at eight in the evening, when the queue is long and the power just tripped.</blockquote>
          <figcaption>{credit("pharmacist-counter")}. <Link href="/credits">All photo credits</Link></figcaption>
        </div>
      </figure>

      <section className="sec" id="counter">
        <div className="wrap">
          <div className="sec-head">
            <h2>A day at the counter</h2>
            <p className="lede">From the first delivery to the last cash count, every step leaves a record you can trace.</p>
          </div>
          <ol className="day">
            <li>
              <time>9:30</time>
              <div className="txt">
                <h3>Receive the distributor&apos;s delivery</h3>
                <p className="muted">Enter paid and bonus boxes against the purchase order. MTK Meds works out the true cost per tablet, freight included, and flags short deliveries.</p>
                <ul className="ticks"><li>Batch and expiry recorded on every box</li><li>Short and expired stock tracked until credited</li></ul>
              </div>
              <figure className="shot"><Image src="/images/app/receive-crop.png" alt="Receive stock form: supplier, invoice number, purchase order, freight and product" width={880} height={430} sizes="(max-width: 860px) 100vw, 560px" /><figcaption>Receive</figcaption></figure>
            </li>
            <li>
              <time>13:15</time>
              <div className="txt">
                <h3>Sell the exact pack, at the right price</h3>
                <p className="muted">Scan or type a name in English or Roman Urdu. Look-alike names are written in Tall Man letters, the strength is always bold, and the oldest safe batch is picked for you.</p>
                <ul className="ticks"><li>Cash, Raast QR or khata</li><li>Hold a sale while you serve the next customer</li></ul>
              </div>
              <figure className="shot"><Image src="/images/app/counter-review-crop.png" alt="Payment review on the counter: cash, Raast QR or khata, with each line's batch and expiry" width={1140} height={630} sizes="(max-width: 860px) 100vw, 560px" /><figcaption>Sale and payment review</figcaption></figure>
            </li>
            <li>
              <time>17:00</time>
              <div className="txt">
                <h3>See what expires before it expires</h3>
                <p className="muted">The expiry view groups stock at 30, 60 and 90 days, so you can return it to the supplier while there is still credit to recover.</p>
                <ul className="ticks"><li>Pharmacist can hold a batch on every till at once</li><li>Recalls reach the counter even after a sync gap</li></ul>
              </div>
              <figure className="shot"><Image src="/images/app/expiry-crop.png" alt="Expiry check for the next 90 days: expired batches marked blocked, others by days left" width={1440} height={630} sizes="(max-width: 860px) 100vw, 560px" /><figcaption>Expiry</figcaption></figure>
            </li>
            <li>
              <time>22:45</time>
              <div className="txt">
                <h3>Close the shift on one screen</h3>
                <p className="muted">Count the cash drawer. MTK Meds shows what was expected, what is still waiting on QR, what went on khata, and asks for a reason if the difference is large.</p>
                <ul className="ticks"><li>Blind stock counts, approved by a second person</li><li>Every adjustment kept in the ledger, never edited</li></ul>
              </div>
              <figure className="shot"><Image src="/images/app/close-crop.png" alt="Close shift: opening float, cash counted, expected cash, variance and the required explanation" width={760} height={370} sizes="(max-width: 860px) 100vw, 560px" /><figcaption>Close shift</figcaption></figure>
            </li>
          </ol>
        </div>
      </section>

      <section className="sec dark" id="offline">
        <div className="wrap outage">
          <div>
            <h2>The internet will go down. Billing won&apos;t.</h2>
            <p className="lede" style={{ marginTop: 18 }}>The counter is an installable app that keeps its catalogue, prices and safety holds on the computer. Bills wait safely on the till and go up once the line is back.</p>
            <p className="muted small" style={{ marginTop: 14 }}>An example evening. Times and amounts are illustrative; the behaviour is what our recovery tests check.</p>
          </div>
          <ol className="log" aria-label="An example evening without internet">
            <li><time>19:42</time><span><span className="warn">Connection lost.</span> The bar turns amber. Selling continues.</span></li>
            <li><time>19:43</time><span>Bill 1094 saved on the till. 1 waiting.</span></li>
            <li><time>20:31</time><span>14 bills saved on the till, PKR 18,240.00 waiting. The oldest has been waiting 49 minutes.</span></li>
            <li><time>20:58</time><span>Power cut. The PC restarts, and the counter opens again with all 14 bills still waiting.</span></li>
            <li><time>21:06</time><span><span className="ok">Back online.</span> 14 bills posted, each exactly once. Nothing to re-enter.</span></li>
          </ol>
        </div>
      </section>

      <section className="sec" id="khata">
        <div className="wrap split">
          <div>
            <h2>Khata without the register</h2>
            <p className="lede" style={{ marginTop: 18 }}>Give credit to regular customers with a limit you set. The balance shows at checkout, and a weekly SMS reminder never names a medicine.</p>
            <div className="sms">
              {reminder.romanUrdu}
              <small>The reminder exactly as the system writes it.</small>
            </div>
          </div>
          <div className="ledger">
            <h3>Shahmeer Shakir · limit {formatPKR(150_000)}</h3>
            <table>
              <thead><tr><th>Date</th><th>Entry</th><th className="num">Amount</th><th className="num">Balance</th></tr></thead>
              <tbody>
                {KHATA.map((k) => {
                  running += k.debit - k.credit;
                  return (
                    <tr key={k.what}>
                      <td>{k.date}</td><td>{k.what}</td>
                      <td className="num">{k.credit ? `−${(k.credit / 100).toFixed(2)}` : (k.debit / 100).toFixed(2)}</td>
                      <td className="num">{(running / 100).toFixed(2)}</td>
                    </tr>
                  );
                })}
                <tr><td /><td><b>Owes</b></td><td /><td className="num due">{formatPKR(running)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="sec" id="owner" style={{ background: "var(--white)", borderBlock: "1px solid var(--foil)" }}>
        <div className="wrap split">
          <div className="phone"><Image src="/images/app/owner-mobile.png" alt="Owner view on a phone: today's sales, yesterday, khata outstanding and items needing attention" width={780} height={1688} sizes="320px" /></div>
          <div>
            <h2>Your shop, on your phone</h2>
            <p className="lede" style={{ marginTop: 18 }}>Today&apos;s sales, yesterday, money out on khata, and anything that needs you: stock exceptions, counts to approve, batches about to expire, bills not yet synced.</p>
            <ul className="index" style={{ marginTop: 28, gridTemplateColumns: "1fr" }}>
              <li><h3>Approve from anywhere</h3><p>Counts and price changes wait for you instead of being decided at the counter.</p></li>
              <li><h3>Branches and transfers</h3><p>Send stock between branches, first expiry first, with shortages explained.</p></li>
              <li><h3>Profit you can trust</h3><p>Gross profit uses the landed cost of each batch, bonus stock and freight included.</p></li>
            </ul>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap store-teaser">
          <div className="browser">
            <div className="bar"><i /><i /><i /><span>mtkmeds.com/hadi-medical-hall</span></div>
            <Image src="/images/app/storefront.png" alt="Hadi Medical Hall online storefront built on MTK Meds" width={1440} height={900} sizes="(max-width: 860px) 100vw, 700px" />
          </div>
          <div>
            <h2>Your own storefront, fed by your till</h2>
            <p className="lede" style={{ marginTop: 18 }}>Customers search your shelf online and collect from your counter. Stock comes straight from the till, prescription medicines wait for a pharmacist&apos;s quote, and controlled medicines are never listed.</p>
            <div className="btn-row" style={{ marginTop: 26 }}><Link className="btn btn-line" href="/hadi-medical-hall">Open the Hadi Medical Hall demo</Link></div>
          </div>
        </div>
      </section>

      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="sec-head">
            <h2>Everything a licensed pharmacy runs on</h2>
            <p className="lede">One system for the counter, the stock room, the pharmacist and the owner.</p>
          </div>
          <ul className="index">
            <li><h3>Purchase orders and receiving</h3><p>Paid and bonus quantities, three-way match, landed cost per unit.</p></li>
            <li><h3>Supplier returns and credit</h3><p>Expired and damaged stock tracked until the credit note arrives.</p></li>
            <li><h3>Sale-linked returns</h3><p>Returned packs go to quarantine, never straight back on the shelf.</p></li>
            <li><h3>Blind stock counts</h3><p>Counters don&apos;t see the expected number; a second person approves.</p></li>
            <li><h3>Look-alike name warnings</h3><p>Tall Man lettering and a warning when two names are easy to confuse.</p></li>
            <li><h3>Complaints and recalls</h3><p>Bilingual complaint intake, batch holds and a recall drill you can run.</p></li>
            <li><h3>Roles and approvals</h3><p>Cashier, pharmacist, buyer and owner each see only what they need.</p></li>
            <li><h3>Full export, any time</h3><p>Your data is yours. Export everything, encrypted, whenever you want.</p></li>
          </ul>
        </div>
      </section>

      <section className="sec" style={{ background: "var(--white)", borderBlock: "1px solid var(--foil)" }}>
        <div className="wrap">
          <div className="sec-head">
            <h2>Plans per pharmacy, per month</h2>
            <p className="lede">Start with a free trial. Assisted setup and staff training are quoted once, after we see your stock list.</p>
          </div>
          <div className="table-scroll">
            <table className="prices">
              <thead>
                <tr><th scope="col"><span className="sr-only">Plan</span></th>{PLANS.map((p) => <th scope="col" key={p.id}>{p.name}<small>{p.for}</small></th>)}</tr>
              </thead>
              <tbody>
                <tr><th scope="row">Price</th>{PLANS.map((p) => <td key={p.id}><span className="amt">{formatPKR(p.pricePaisa).replace(".00", "")}</span> <span className="muted small">/ month</span></td>)}</tr>
                <tr><th scope="row">Branches</th>{PLANS.map((p) => <td key={p.id}>{p.limits.branches}</td>)}</tr>
                <tr><th scope="row">Counter tills</th>{PLANS.map((p) => <td key={p.id}>{p.limits.tills}</td>)}</tr>
                <tr><th scope="row">Staff accounts</th>{PLANS.map((p) => <td key={p.id}>{p.limits.staff}</td>)}</tr>
                <tr><th scope="row">Owner app</th>{PLANS.map((p) => <td key={p.id} className={p.id === "core" ? "no" : "yes"}>{p.id === "core" ? "Not included" : "Included"}</td>)}</tr>
              </tbody>
            </table>
          </div>
          <div className="btn-row" style={{ marginTop: 24 }}><Link className="btn btn-line" href="/pricing">Compare plans in full</Link></div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap founder">
          <figure>
            <Image src={FOUNDER.photo} alt={`${FOUNDER.name}, ${FOUNDER.role}`} width={720} height={1080} sizes="(max-width: 760px) 280px, 400px" />
          </figure>
          <div>
            <h2 style={{ marginBottom: 18 }}>Built in Pakistan, by people you can call</h2>
            <p className="lede" style={{ marginBottom: 20 }}>MTK Meds is made by MTK Codex. During the pilot, the people who wrote the software set up your counter with your staff and take your support calls.</p>
            <p><b>{FOUNDER.name}</b><br /><span className="muted">{FOUNDER.role}</span></p>
          </div>
        </div>
      </section>

      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="sec-head"><h2>Questions owners ask us</h2></div>
          <div className="faq">
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <div className="a"><p>{f.a}</p><span className="urdu" lang="ur">{f.ur}</span></div>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" id="demo" style={{ background: "var(--white)", borderTop: "1px solid var(--foil)" }}>
        <div className="wrap demo">
          <div>
            <h2>See it at your own counter</h2>
            <p className="lede" style={{ marginTop: 18 }}>Tell us about your pharmacy. We&apos;ll call to set a time, bring the demo to your shop and show it with your own medicines.</p>
            <figure className="shot" style={{ marginTop: 28 }}>
              <Image src="/images/photos/pharmacy-shelves.jpg" alt="Pharmacy shelves stocked with boxed medicines" width={1024} height={683} sizes="(max-width: 860px) 100vw, 460px" />
            </figure>
          </div>
          <DemoForm />
        </div>
      </section>
    </>
  );
}
