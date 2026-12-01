"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useIntentPrefetch, useTrailerPreview } from "@/lib/intent-prefetch";
import { DetailModal } from "./detail-modal";
import { ChevronLeft, ChevronRight, Star, Plus, Check, Play } from "lucide-react";

import type { MediaItem } from "@/lib/tmdb";
import { inWatchlist, toggleWatchlist } from "@/lib/storage/watchlist";
import { useActiveProfile, useStorageField } from "@/lib/storage/hooks";
import { normalizePreferences } from "@/lib/storage/preferences";
import { ratingRo } from "@/lib/format";

export function CardImage({ item, priority = false, wide = false }: { item: MediaItem; priority?: boolean; wide?: boolean }) {
  const src = wide
    ? (item.backdrop_path ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}` : (item.poster_path ? `https://image.tmdb.org/t/p/w780${item.poster_path}` : ""))
    : (item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : (item.backdrop_path ? `https://image.tmdb.org/t/p/w500${item.backdrop_path}` : ""));
  if (!src) return <div className="card-img empty" />;
  return (
    <Image
      src={src}
      alt={item.title}
      fill
      sizes={wide ? "400px" : "200px"}
      priority={priority}
      className="card-img"
    />
  );
}

export function MediaCard({ item, priority = false, wide = false, index }: { item: MediaItem; priority?: boolean; wide?: boolean; index?: number }) {
  const profile = useActiveProfile();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [sitePrefs] = useStorageField<Record<string, unknown>>("cadru-next.preferences");
  const site = useMemo(() => normalizePreferences(sitePrefs), [sitePrefs]);
  const [modalOpen, setModalOpen] = useState(false);
  const isSaved = saved ?? (() => { try { return inWatchlist(profile.active, { kind: item.kind, id: item.id }); } catch { return false; } })();
  // prefetch pe intenție (hover ținut / focus TV / touch), nu la viewport
  const prefetchProps = useIntentPrefetch(`/watch/${item.kind}/${item.id}`);
  // previzualizare trailer după 1.5s de dwell (semnătura Netflix)
  const { trailerUrl, onPointerEnter: trailerIn, onPointerLeave: trailerOut } = useTrailerPreview(item.kind, item.id);

  return (
    <div className={`media-card ${wide ? "wide" : ""}`} data-tv-focus>
      <Link
        href={`/watch/${item.kind}/${item.id}`}
        prefetch={false}
        className="card-link"
        aria-label={`${item.title} — deschide`}
        onPointerEnter={() => { prefetchProps.onPointerEnter(); trailerIn(); }}
        onPointerLeave={() => { prefetchProps.onPointerLeave(); trailerOut(); }}
        onFocus={prefetchProps.onFocus}
        onTouchStart={prefetchProps.onTouchStart}
        onClick={(event) => {
          if (site.detailViewType !== "modal") return;
          event.preventDefault();
          setModalOpen(true);
        }}
      >
          <span className="card-frame">
          <CardImage item={item} priority={priority} wide={wide} />
          {trailerUrl && (
            <span className="card-trailer" aria-hidden>
              <iframe src={trailerUrl} allow="autoplay; encrypted-media" tabIndex={-1} title="" />
            </span>
          )}
          {/* Panou info la hover (semnătura Netflix): match % + an + tip + acțiuni rapide.
              aria-hidden + pointer-events:none — tot cardul rămâne link. */}
          {item.vote_average > 0 && (
            <span className="card-hover-info" aria-hidden>
              <span className="chi-top">
                <span className={`chi-match ${item.vote_average >= 7 ? "good" : ""}`}>{Math.round(item.vote_average * 10)}% potrivire</span>
                {item.release_date ? <span className="chi-year">{item.release_date.slice(0, 4)}</span> : null}
                <span className="chi-kind">{item.kind === "tv" ? "Serial" : "Film"}</span>
              </span>
              <span className="chi-actions">
                <span className="chi-btn"><Play size={11} aria-hidden /></span>
                <span className="chi-btn"><Plus size={11} aria-hidden /></span>
                <span className="chi-btn"><ChevronRight size={11} aria-hidden /></span>
              </span>
            </span>
          )}
          {typeof index === "number" && <span className="top10-rank" aria-hidden>{index + 1}</span>}
          {item.vote_average > 6.5 && (
            <span className="card-rating">
              <Star size={11} aria-hidden /> {ratingRo(item.vote_average)}
            </span>
          )}
          <span className="card-play" aria-hidden>
            <Play size={16} />
          </span>
        </span>
        <span className="card-title">{item.title}</span>
        <span className="card-meta">
          {item.release_date?.slice(0, 4) || "—"} · {item.kind === "tv" ? "Serial" : "Film"}
        </span>
      </Link>
      <button
        type="button"
        className={`card-save ${isSaved ? "saved" : ""}`}
        aria-label={isSaved ? "Elimină din Lista mea" : "Adaugă în Lista mea"}
        onClick={(event) => {
          event.preventDefault();
          toggleWatchlist(profile.active, { kind: item.kind, id: item.id });
          setSaved(!isSaved);
        }}
        data-tv-focus
      >
        {isSaved ? <Check size={13} aria-hidden /> : <Plus size={13} aria-hidden />}
      </button>
      {modalOpen && <DetailModal kind={item.kind} id={item.id} onClose={() => setModalOpen(false)} />}
    </div>
  );
}

export function Row({
  title,
  subtitle,
  children,
  href,
  top10 = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  href?: string;
  top10?: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const scrollBy = (delta: number) => {
    scroller.current?.scrollBy({ left: delta, behavior: "smooth" });
  };
  return (
    <section className="row" aria-label={title}>
      <div className="row-head">
        <h2 className="row-title">{title}</h2>
        {subtitle && <span className="row-subtitle">{subtitle}</span>}
        {href && (
          <Link href={href} className="row-more" data-tv-focus>
            Vezi toate <ChevronRight size={14} aria-hidden />
          </Link>
        )}
      </div>
      <div className="row-body">
        <button type="button" className="row-arrow left" aria-label="Derulează înapoi" onClick={() => scrollBy(-720)} data-tv-focus>
          <ChevronLeft size={20} aria-hidden />
        </button>
        <div ref={scroller} className={`row-scroller ${top10 ? "top10" : ""}`}>
          {children}
        </div>
        <button type="button" className="row-arrow right" aria-label="Derulează înainte" onClick={() => scrollBy(720)} data-tv-focus>
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>
    </section>
  );
}

export function CardsRow({ items, title, subtitle, href, wide = false }: { items: MediaItem[]; title: string; subtitle?: string; href?: string; wide?: boolean }) {
  if (!items.length) return null;
  return (
    <Row title={title} subtitle={subtitle} href={href}>
      {items.map((item, i) => (
        <MediaCard key={`${item.kind}:${item.id}`} item={item} priority={i < 4} wide={wide} />
      ))}
    </Row>
  );
}

export function Top10Row({ items, title }: { items: MediaItem[]; title: string }) {
  if (!items.length) return null;
  return (
    <Row title={title} top10>
      {items.slice(0, 10).map((item, i) => (
        <MediaCard key={`${item.kind}:${item.id}`} item={item} priority={i < 3} index={i} />
      ))}
    </Row>
  );
}
