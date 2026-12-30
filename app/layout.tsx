import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/figtree/index.css";
import "@fontsource-variable/fraunces/standard.css";
import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/geist-mono/index.css";
import "@fontsource-variable/hanken-grotesk/index.css";
import "@fontsource-variable/instrument-sans/standard.css";
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "@fontsource-variable/literata/opsz.css";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/schibsted-grotesk/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

// Vercel fills this in by itself. Other hosts say where the site lives.
export const metadata: Metadata = process.env.SITE_URL ? { metadataBase: new URL(process.env.SITE_URL) } : {};

// A browser only downloads the fonts a page uses, so the unused ones cost nothing.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
