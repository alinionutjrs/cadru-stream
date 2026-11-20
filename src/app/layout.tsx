import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Nav } from "@/components/nav";
import { TvBoot } from "@/components/tv-boot";

export const metadata: Metadata = {
  title: "Cadru — Cinema personal",
  description: "CADRU STREAM — platformă premium de filme și seriale: catalog cinematic, player Apple TV, subtitrări românești și sincronizare audio automată.",
  applicationName: "Cadru Stream",
};

export const viewport: Viewport = {
  themeColor: "#07090D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro">
      <body>
        <TvBoot />
        <Nav />
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="footer-inner">
            <span className="footer-mark">CADRU</span>
            <span className="footer-note">Cinema personal · Player premium · Subtitrări românești · Sincronizare audio automată</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
