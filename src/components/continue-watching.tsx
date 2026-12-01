"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import { normalizeHistory, type HistoryItem } from "@/lib/storage/profiles";
import { useStorageField } from "@/lib/storage/hooks";
import { formatTimecode } from "@/lib/format";
import { useIntentPrefetch } from "@/lib/intent-prefetch";
import type { MediaItem } from "@/lib/tmdb";

/** „Continuă vizionarea” — din istoricul profilului activ (chei originale păstrate). */
export function ContinueWatching() {
  const [history] = useStorageField<HistoryItem[]>("cadru-next.history");
  const [meta, setMeta] = useState<Record<string, MediaItem>>({});
  const entries = normalizeHistory(history).filter((h) => !h.completed && h.time > 10 && h.duration > 0).slice(0, 12);

  useEffect(() => {
    const missing = entries.filter((h) => !meta[`${h.item.kind}:${h.item.id}`]);
    if (!missing.length) return;
    const ids = [...new Set(missing.map((h) => `${h.item.kind}:${h.item.id}`))].slice(0, 12);
    Promise.all(
      ids.map(async (key) => {
        const [kind, id] = key.split(":");
        try {
          const res = await fetch(`/api/tmdb/${kind}/${id}?language=ro-RO`, { cache: "force-cache" });
          if (!res.ok) return null;
          const data = (await res.json()) as MediaItem;
          return { key, data };
        } catch {
          return null;
        }
      })
    ).then((results) => {
      setMeta((prev) => {
        const next = { ...prev };
        for (const r of results) if (r) next[r.key] = r.data;
        return next;
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries.length]);

  if (!entries.length) return null;

  return (
    <section className="row" aria-label="Continuă vizionarea">
      <div className="row-head">
        <h2 className="row-title">Continuă vizionarea</h2>
      </div>
      <div className="row-scroller">
        {entries.map((entry) => {
          const key = `${entry.item.kind}:${entry.item.id}`;
          const item = meta[key];
          return (
            <ContinueCard key={key + (entry.season || "") + (entry.episode || "")} entry={entry} item={item} />
          );
        })}
      </div>
    </section>
  );
}

function ContinueCard({ entry, item }: { entry: HistoryItem; item: MediaItem | undefined }) {
  const href = entry.item.kind === "tv" ? `/watch/tv/${entry.item.id}?s=${entry.season || "1"}&e=${entry.episode || "1"}` : `/watch/movie/${entry.item.id}`;
  const prefetchProps = useIntentPrefetch(href);
  const pct = Math.min(100, Math.round((entry.time / entry.duration) * 100));
  const label = entry.item.kind === "tv" && entry.season ? `S${entry.season} E${entry.episode}` : "";
  return (
    <Link href={href} prefetch={false} className="continue-card" data-tv-focus aria-label={`Continuă ${item?.title || "titlul"}`} {...prefetchProps}>
              <span className="continue-frame">
                {item?.poster_path || item?.backdrop_path ? (
                  <Image
                    src={`https://image.tmdb.org/t/p/w500${item.backdrop_path || item.poster_path}`}
                    alt=""
                    fill
                    sizes="280px"
                    className="card-img"
                  />
                ) : (
                  <span className="card-img empty" />
                )}
                <span className="continue-progress"><span style={{ width: `${pct}%` }} /></span>
                <span className="continue-remaining">{formatTimecode(Math.max(0, entry.duration - entry.time))} rămase</span>
              </span>
              <span className="card-title">{item?.title || "Titlu"}</span>
              <span className="card-meta">{label} · {pct}% vizionat</span>
    </Link>
  );
}

