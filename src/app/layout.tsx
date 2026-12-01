import Link from "next/link";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./netflix.css";
import "./netflin.css";
import { Nav } from "@/components/nav";
import { TvBoot } from "@/components/tv-boot";
import { PwaBoot } from "@/components/pwa-boot";
import { Brand } from "@/components/brand";
import { ProfileSplash } from "@/components/profile-splash";

export const metadata: Metadata = {
  metadataBase: new URL("https://cadru-stream.vercel.app"),
  title: {
    default: "CADRU STREAM — filme și seriale online cu subtitrări românești",
    template: "%s · CADRU STREAM",
  },
  description:
    "CADRU STREAM — platformă premium de filme și seriale: catalog cinematic, player Apple TV, subtitrări românești multi-sursă și sincronizare audio automată.",
  applicationName: "Cadru Stream",
  keywords: ["filme online", "seriale online", "subtitrări românești", "streaming românesc", " filme gratis", "CADRU STREAM"],
  category: "entertainment",
  openGraph: {
    type: "website",
    locale: "ro_RO",
    url: "/",
    siteName: "CADRU STREAM",
    title: "CADRU STREAM — filme și seriale online cu subtitrări românești",
    description: "Catalog cinematic, player Apple TV, subtitrări românești multi-sursă.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "CADRU STREAM" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "CADRU STREAM",
    description: "Filme și seriale online cu subtitrări românești.",
    images: ["/og.png"],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#141414",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro">
      <head>
        {/* Fonturile se încarcă la runtime (ca pe cinejoy.pk) — next/font/google rupe build-urile pe Vercel
            (fetch-ul de fonturi din build a eșuat cu BUILD_UTILS_SPAWN_1 pe toate deployment-urile de producție). */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="CADRU" />
        <link rel="icon" href="/icon-192.png" type="image/png" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <link rel="preconnect" href="https://image.tmdb.org" />
        <link rel="dns-prefetch" href="https://s4.anilist.co" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@100..900&family=Montserrat:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <TvBoot />
        <PwaBoot />
        <Nav />
        <ProfileSplash />
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="footer-brand-row">
            <span className="footer-logo"><Brand footer /></span>
          </div>
          <p className="footer-note">
            CADRU nu găzduiește, nu stochează și nu distribuie fișiere media. Tot conținutul este
            preluat din surse terțe; subtitrările românești sunt agregate din mai multe surse.
          </p>
          <p className="footer-links">
            <a className="footer-contact" href="mailto:contact@cadru.stream">contact@cadru.stream</a>
            <Link href="/settings" className="footer-settings">⚙ Setări</Link>
          </p>
        </footer>
      </body>
    </html>
  );
}
