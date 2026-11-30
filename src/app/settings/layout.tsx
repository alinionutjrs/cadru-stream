import type { Metadata } from "next";

export const metadata: Metadata =  {
  title: "Setări",
  description: "Setările aplicației CADRU STREAM.",
  robots: { index: false, follow: false },
};

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
