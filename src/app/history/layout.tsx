import type { Metadata } from "next";

export const metadata: Metadata =  {
  title: "Istoric",
  description: "Continuă vizionarea de unde ai rămas.",
  robots: { index: false, follow: false },
};

export default function HistoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
