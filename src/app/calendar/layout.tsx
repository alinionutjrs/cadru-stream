import type { Metadata } from "next";

export const metadata: Metadata =  {
  title: "Calendar lansări",
  description: "Lansările recente și viitoare din cinematografe, pe zile, cu afișe și rating.",
};

export default function CalendarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
