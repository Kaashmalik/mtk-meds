import type { Metadata, Viewport } from "next";
import "@mtk/ui/tokens.css";
import "./globals.css";
import { UiProvider } from "@/components/ui";

export const metadata: Metadata = {
  title: "MTK Meds Counter",
  description: "MTK Meds counter terminal",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#0F766E", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-PK" dir="ltr">
      <body><UiProvider>{children}</UiProvider></body>
    </html>
  );
}
