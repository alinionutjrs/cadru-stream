import type { Metadata } from "next";

import { NewHotTabs } from "@/components/new-hot";
import { tmdbList } from "@/lib/tmdb";

export const metadata: Metadata = {
  title: "Nou & Popular — CADRU",
  description: "Titluri în tendințe și premierile care urmează, cu memento-uri de lansare.",
};

export const dynamic = "force-dynamic"; // nu prerenderăm la build (TMDB poate lipsi din env-ul de build)

/** Nou & Popular (§9.33, patern Nightflix „New & Hot"): tendințe + apare curând + memento-uri. */
export default async function NewHotPage() {
  let trending: Awaited<ReturnType<typeof tmdbList>> = [];
  let upcoming: Awaited<ReturnType<typeof tmdbList>> = [];
  try {
    const [tr, um, ota] = await Promise.all([
      tmdbList("/trending/all/week", {}, 300),
      tmdbList("/movie/upcoming", {}, 300),
      tmdbList("/tv/on_the_air", {}, 300),
    ]);
    trending = tr;
    upcoming = [...um.slice(0, 18), ...ota.slice(0, 18)];
  } catch {
    // TMDB indisponibil: pagina se randează goală, fără eroare 500
  }
  return <NewHotTabs trending={trending} upcoming={upcoming} />;
}
