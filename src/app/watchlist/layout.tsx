import type { Metadata } from "next";

export const metadata: Metadata =  {
  title: "Lista mea",
  description: "Titlurile salvate în lista ta personală.",
  robots: { index: false, follow: false },
};

export default function WatchlistLayout({ children }: { children: React.ReactNode }) {
  return children;
}
