import Link from "next/link";
import { SITE } from "@/lib/site";
import { Mark } from "@/components/Mark";
import "./site.css";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const year = new Date().getFullYear();
  return (
    <div className="site">
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <div className="wrap">
          <Link className="brand" href="/" aria-label={`${SITE.name} home`}><Mark />{SITE.name}</Link>
          <nav className="nav" aria-label="Main">
            <Link href="/#counter">Counter</Link>
            <Link href="/#offline">Offline</Link>
            <Link href="/#khata">Khata</Link>
            <Link href="/hadi-medical-hall">Storefront</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/security">Security</Link>
          </nav>
          <Link className="btn btn-primary" href="/#demo">Book a demo</Link>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="foot">
        <div className="wrap">
          <div className="cols">
            <div>
              <Link className="brand" href="/"><Mark />{SITE.name}</Link>
              <p className="muted small" style={{ marginTop: 12, maxWidth: "36ch" }}>{SITE.description}</p>
            </div>
            <div>
              <h4>Product</h4>
              <ul>
                <li><Link href="/#counter">Counter and stock</Link></li>
                <li><Link href="/#khata">Khata</Link></li>
                <li><Link href="/#owner">Owner app</Link></li>
                <li><Link href="/hadi-medical-hall">Storefront demo</Link></li>
                <li><Link href="/pricing">Pricing</Link></li>
              </ul>
            </div>
            <div>
              <h4>Trust</h4>
              <ul>
                <li><Link href="/security">Security</Link></li>
                <li><Link href="/privacy">Privacy</Link></li>
                <li><Link href="/terms">Terms</Link></li>
                <li><Link href="/credits">Photo credits</Link></li>
              </ul>
            </div>
            <div>
              <h4>Contact</h4>
              <ul>
                <li><a href={`mailto:${SITE.email}`}>{SITE.email}</a></li>
                <li><Link href="/#demo">Book a demo</Link></li>
                <li><a href={SITE.posUrl}>Staff sign-in</a></li>
              </ul>
            </div>
          </div>
          <div className="legal">
            <p>© {year} {SITE.name}, built by <a href={SITE.maker.url}>{SITE.maker.name}</a>. Prices in PKR, excluding taxes.</p>
            <p>MTK Meds is software for licensed pharmacies. It does not give medical advice, and it does not sell medicine itself.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
