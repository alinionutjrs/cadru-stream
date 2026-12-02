"use client";

import { useEffect, useMemo, useState } from "react";

import { CardsRow } from "./cards";
import { normalizeHistory, type HistoryItem } from "@/lib/storage/profiles";
import { useStorageField } from "@/lib/storage/hooks";
import type { MediaItem } from "@/lib/tmdb";

/**
 * Because You Watched (§9.32, din Nightflix): un rând per titlu vizionat recent,
 * „Pentru că ai vizionat {titlu}", cu recomandările TMDB ale acelui titlu —
 * excludând tot ce e deja în istoric (patern Nightflix FEATURE_BECAUSE_YOU_WATCHED).
 */
export function BecauseYouWatchedRows() {
  const [history] = useStorageField<HistoryItem[]>("cadru-next.history");
  const [rows, setRows] = useState<{ title: string; items: MediaItem[] }[]>([]);

  const seeds = useMemo(() => {
    const seen = new Set<string>();
    return normalizeHistory(history)
      .map((h) => h.item)
      .filter((i) => {
        const key = `${i.kind}:${i.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 2);
  }, [history]);

  const historyKeys = useMemo(() => {
    const seen = new Set<string>();
    for (const h of normalizeHistory(history)) seen.add(`${h.item.kind}:${h.item.id}`);
    return [...seen].join(",");
  }, [history]);

  useEffect(() => {
    if (!seeds.length) {
      setRows([]);
      return;
    }
    (async () => {
      const out: { title: string; items: MediaItem[] }[] = [];
      for (const seed of seeds) {
        try {
          const [metaRes, recRes] = await Promise.all([
            fetch(`/api/tmdb/${seed.kind}/${seed.id}`, { cache: "no-store" }),
            fetch(`/api/recommendations?basedOn=${seed.kind}:${seed.id}&limit=12&exclude=${encodeURIComponent(historyKeys)}`, { cache: "no-store" }),
          ]);
          const meta = (await metaRes.json()) as { title?: string };
          const rec = (await recRes.json()) as { results?: MediaItem[]; personalized?: boolean };
          if (rec.personalized && (rec.results || []).length >= 4) {
            out.push({ title: meta.title || "titlul vizionat", items: rec.results || [] });
          }
        } catch {
          /* rând best-effort */
        }
      }
      setRows(out);
    })();
  }, [seeds, historyKeys]);

  if (!rows.length) return null;
  return (
    <>
      {rows.map((r) => (
        <CardsRow key={r.title} items={r.items} title={`Pentru că ai vizionat ${r.title}`} />
      ))}
    </>
  );
}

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
