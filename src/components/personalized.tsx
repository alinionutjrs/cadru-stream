"use client";

import { useEffect, useMemo, useState } from "react";

import { CardsRow } from "./cards";
import { normalizeHistory, type HistoryItem } from "@/lib/storage/profiles";
import { useStorageField } from "@/lib/storage/hooks";
import type { MediaItem } from "@/lib/tmdb";

/** Recomandări personalizate din istoric (Recomandări TMDB pe ultimele titluri). */
export function PersonalizedRow() {
  const [history] = useStorageField<HistoryItem[]>("cadru-next.history");
  const [items, setItems] = useState<MediaItem[]>([]);
  const [personalized, setPersonalized] = useState(false);

  const seeds = useMemo(
    () =>
      normalizeHistory(history)
        .slice(0, 4)
        .map((h) => `${h.item.kind}:${h.item.id}`)
        .join(","),
    [history]
  );

  useEffect(() => {
    (async () => {
      try {
        const params = new URLSearchParams({ limit: "14" });
        if (seeds) params.set("basedOn", seeds);
        const res = await fetch(`/api/recommendations?${params}`, { cache: "no-store" });
        const data = (await res.json()) as { results?: MediaItem[]; personalized?: boolean };
        setItems(data.results || []);
        setPersonalized(!!data.personalized);
      } catch {
        setItems([]);
      }
    })();
  }, [seeds]);

  if (!items.length) return null;
  return (
    <CardsRow
      items={items}
      title="Recomandări pentru tine"
      subtitle={personalized ? "bazate pe vizionările tale" : "tendințe populare"}
    />
  );
}
