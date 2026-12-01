"use client";

import Link from "next/link";

import { useIntentPrefetch } from "@/lib/intent-prefetch";

/** Card anime (AniList) cu prefetch pe intenție — pagina de titlu anime. */
export function AnimeCard({ id, title, cover, year, score }: { id: number; title: string; cover: string; year?: number | null; score?: number | null }) {
  const prefetchProps = useIntentPrefetch(`/title/anime/${id}`);
  return (
    <Link
      href={`/title/anime/${id}`}
      prefetch={false}
      className="anime-card"
      data-tv-focus
      aria-label={title}
      {...prefetchProps}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover} alt="" loading="lazy" className="anime-poster" />
      <span className="card-title">{title}</span>
      <span className="card-meta">
        {year || ""}
        {score ? ` · ${(score / 10).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} ★` : ""}
      </span>
    </Link>
  );
}
