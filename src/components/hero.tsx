"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Play, Plus, Check, Info } from "lucide-react";

import type { MediaItem } from "@/lib/tmdb";
import { inWatchlist, toggleWatchlist } from "@/lib/storage/watchlist";
import { useActiveProfile } from "@/lib/storage/hooks";

export interface HeroItem extends MediaItem {
  logo?: string | null;
}

/** Hero cinematic — stil Apple TV: fundal full-bleed, logo, meta, CTA-uri. */
export function Hero({ items }: { items: HeroItem[] }) {
  const [index, setIndex] = useState(0);
  const profile = useActiveProfile();
  const item = items[index];
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (items.length <= 1) return;
    const interval = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 8000);
    return () => window.clearInterval(interval);
  }, [items.length]);

  useEffect(() => {
    try {
      setSaved(item ? inWatchlist(profile.active, { kind: item.kind, id: item.id }) : false);
    } catch {
      setSaved(false);
    }
  }, [item, profile.active]);

  if (!item) return null;

  return (
    <section className="hero" aria-label="Recomandat acum">
      <div className="hero-bg">
        {items.map((it, i) => (
          <Image
            key={`${it.kind}:${it.id}`}
            src={`https://image.tmdb.org/t/p/original${it.backdrop_path || it.poster_path || ""}`}
            alt=""
            fill
            priority={i === 0}
            sizes="100vw"
            className={`hero-image ${i === index ? "visible" : ""}`}
          />
        ))}
        <div className="hero-scrim" />
      </div>
      <div className="hero-content">
        {item.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.logo} alt={item.title} className="hero-logo" />
        ) : (
          <h1 className="hero-title">{item.title}</h1>
        )}
        <p className="hero-meta">
          {item.release_date?.slice(0, 4)} · {item.kind === "tv" ? "Serial" : "Film"}
          {item.vote_average > 0 ? ` · ${item.vote_average.toLocaleString("ro-RO", { maximumFractionDigits: 1 })} TMDB` : ""}
        </p>
        {item.overview && <p className="hero-overview">{item.overview}</p>}
        <div className="hero-actions">
          <Link href={`/watch/${item.kind}/${item.id}`} className="btn primary hero-cta" data-tv-focus>
            <Play size={16} aria-hidden /> Vizionează
          </Link>
          <button
            type="button"
            className="btn glass hero-cta"
            onClick={() => setSaved(toggleWatchlist(profile.active, { kind: item.kind, id: item.id }))}
            aria-pressed={saved}
            data-tv-focus
          >
            {saved ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />} Lista mea
          </button>
          <Link href={`/watch/${item.kind}/${item.id}`} className="btn ghost hero-cta" data-tv-focus>
            <Info size={16} aria-hidden /> Detalii
          </Link>
        </div>
        <div className="hero-dots" role="tablist" aria-label="Titluri recomandate">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Titlul ${i + 1}`}
              className={`hero-dot ${i === index ? "active" : ""}`}
              onClick={() => setIndex(i)}
              data-tv-focus
            />
          ))}
        </div>
      </div>
    </section>
  );
}
