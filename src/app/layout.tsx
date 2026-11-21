import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/nav";
import { TvBoot } from "@/components/tv-boot";
import { Brand } from "@/components/brand";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700", "800"], variable: "--font-montserrat", display: "swap" });

export const metadata: Metadata = {
  title: "CADRU — Cinema personal",
  description: "CADRU STREAM — platformă premium de filme și seriale: catalog cinematic, player Apple TV, subtitrări românești și sincronizare audio automată.",
  applicationName: "Cadru Stream",
};

export const viewport: Viewport = {
  themeColor: "#04120B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro" className={`${inter.variable} ${montserrat.variable}`}>
      <body>
        <TvBoot />
        <Nav />
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="footer-brand-row">
            <span className="footer-logo"><Brand footer /></span>
          </div>
          <p className="footer-note">
            CADRU nu găzduiește, nu stochează și nu distribuie fișiere media. Tot conținutul este
            preluat din surse terțe; subtitrările românești sunt agregate din mai multe surse.
          </p>
          <a className="footer-contact" href="mailto:contact@cadru.stream">contact@cadru.stream</a>
        </footer>
      </body>
    </html>
  );
}
