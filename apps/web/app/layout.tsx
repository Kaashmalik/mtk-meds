import type { Metadata, Viewport } from "next";
import { Archivo, IBM_Plex_Mono, Noto_Nastaliq_Urdu } from "next/font/google";
import { SITE } from "@/lib/site";
import "./globals.css";

// Archivo's width axis gives the carton-style expanded headlines; body text uses the normal width.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--f-archivo", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--f-mono", display: "swap" });
const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], weight: ["400", "600"], variable: "--f-urdu", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  openGraph: { type: "website", siteName: SITE.name, locale: "en_PK", images: ["/og.jpg"] },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#0A7B50", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-PK" dir="ltr" className={`${archivo.variable} ${plexMono.variable} ${nastaliq.variable}`}>
      <body>{children}</body>
    </html>
  );
}
