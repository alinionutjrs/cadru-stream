import type { MetadataRoute } from "next";

import { tmdbList } from "@/lib/tmdb";
import { aniTrending } from "@/lib/catalog";
import { vzShows } from "@/lib/veziaici";

export const dynamic = "force-dynamic";

const BASE = "https://cadru-stream.vercel.app";

/**
 * Sitemap cu pagini statice + titluri curente (trending movie/tv).
 * `force-dynamic` → regenerat la cerere (Vercel îl cache-uiește pe CDN).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/explore`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/explore?type=movie&sort=trending`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${BASE}/explore?type=tv`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${BASE}/explore?type=anime`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${BASE}/ro-tv`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${BASE}/calendar`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${BASE}/shorts`, lastModified: now, changeFrequency: "weekly", priority: 0.5 },
  ];

  try {
    const [movies, tvs] = await Promise.allSettled([
      tmdbList("/trending/movie/week", {}, 3600),
      tmdbList("/trending/tv/week", {}, 3600),
    ]);
    const movieItems = movies.status === "fulfilled" ? movies.value.slice(0, 50) : [];
    const tvItems = tvs.status === "fulfilled" ? tvs.value.slice(0, 50) : [];
    const titleEntries: MetadataRoute.Sitemap = [...movieItems, ...tvItems].map((item) => ({
      url: `${BASE}/title/${item.kind}/${item.id}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }));
    const anime = await aniTrending(16).catch(() => []);
    const animeEntries: MetadataRoute.Sitemap = anime.map((a) => ({
      url: `${BASE}/title/anime/${a.id}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    }));
    const vz = await vzShows().catch(() => []);
    const vzTop = vz.slice().sort((a, b) => b.count - a.count).slice(0, 12);
    const vzEntries: MetadataRoute.Sitemap = vzTop.map((show) => ({
      url: `${BASE}/ro-tv/${show.id}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.5,
    }));
    return [...staticEntries, ...titleEntries, ...animeEntries, ...vzEntries];
  } catch {
    return staticEntries;
  }
}
