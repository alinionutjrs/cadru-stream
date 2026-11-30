import type { MetadataRoute } from "next";

import { tmdbList } from "@/lib/tmdb";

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
    return [...staticEntries, ...titleEntries];
  } catch {
    return staticEntries;
  }
}
