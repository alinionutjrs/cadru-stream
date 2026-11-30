/* eslint-disable @next/next/no-img-element */
import { tmdbFetch } from "@/lib/tmdb";
import type { Metadata } from "next";
import { ShortsFeed } from "@/components/shorts-feed";

export const dynamic = "force-dynamic";

/**
 * CADRU Shorts — feed vertical de trailere (echivalentul Shorts din cinejoy.pk):
 * titluri în tendințe cu trailer YouTube, derulare verticală tip feed, redare mută.
 */

export interface ShortsItem {
  kind: "movie" | "tv";
  id: number;
  title: string;
  overview: string;
  backdrop: string | null;
  year: string;
  rating: number | null;
  youtubeKey: string;
}

export const metadata: Metadata = {
  title: "Shorts",
  description: "Clipuri scurte din titluri populare.",
  robots: { index: false, follow: false },
};

export default async function ShortsPage() {
  const trending = await tmdbFetch<{ results?: { id: number; title?: string; name?: string; backdrop_path?: string | null; overview?: string; release_date?: string; first_air_date?: string; vote_average?: number }[] }>(
    "/trending/all/week",
    { ttl: 600 }
  ).catch(() => ({ results: [] }));

  const candidates = (trending.results || []).slice(0, 14);
  const items = await Promise.all(
    candidates.map(async (r) => {
      const kind = r.title ? "movie" : "tv";
      try {
        const videos = await tmdbFetch<{ results?: { key: string; site: string; type: string; official?: boolean }[] }>(
          `/${kind}/${r.id}/videos`,
          { ttl: 1800, language: "en-US" }
        );
        const vid = (videos.results || []).find((v) => v.site === "YouTube" && /Trailer|Teaser/i.test(v.type));
        if (!vid) return null;
        return {
          kind,
          id: r.id,
          title: r.title || r.name || "",
          overview: r.overview || "",
          backdrop: r.backdrop_path || null,
          year: (r.release_date || r.first_air_date || "").slice(0, 4),
          rating: typeof r.vote_average === "number" ? r.vote_average : null,
          youtubeKey: vid.key,
        } satisfies ShortsItem;
      } catch {
        return null;
      }
    })
  );

  const feed = items.filter((i): i is ShortsItem => i !== null).slice(0, 10);

  return (
    <div className="page-shorts">
      <h1 className="shorts-title">Shorts</h1>
      <p className="shorts-sub">Trailere în tendințe — derulezi vertical, ca la cinejoy. Săgețile sus/jos navighează.</p>
      {feed.length ? <ShortsFeed items={feed} /> : <p className="menu-note">Niciun trailer disponibil momentan.</p>}
    </div>
  );
}
