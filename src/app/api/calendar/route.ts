import { NextRequest } from "next/server";
import { z } from "zod";
import { parseQuery, rateLimit, clientIp, jsonError } from "@/lib/api-guard";
import { getSeasonEpisodes, tvmazeScheduleByImdb, type EpisodeInfo } from "@/lib/catalog";
import { tmdbFetchLocalized } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

const schema = z.object({
  ids: z.string().max(600).optional().default(""), // "tv:1396,tv:1399"
  days: z.string().regex(/^\d{1,3}$/).optional().default("14"),
});

export interface CalendarEntry {
  kind: "tv";
  id: number;
  title: string;
  season: number;
  episode: number;
  episodeName: string;
  air_date: string;
  still_path: string | null;
  source: "tmdb" | "tvmaze";
}

/**
 * Calendarul episoadelor: pentru serialele urmărite (localStorage), apelăm
 * TVmaze (fără cheie) pentru programul real + TMDB pentru localizare ro-RO.
 */
export async function GET(request: NextRequest) {
  if (!rateLimit(`calendar:${clientIp(request)}`, 20, 60_000)) {
    return jsonError("Limită cereri atinsă temporar.", 429);
  }
  const parsed = await parseQuery(request, schema);
  if (!parsed.data) return parsed.error;
  const { ids, days } = parsed.data;
  const horizonDays = Number(days);
  const from = new Date();
  const to = new Date(Date.now() + horizonDays * 86400000);

  const showIds = ids
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => {
      const [kind, id] = token.split(":");
      return { kind: kind === "tv" ? "tv" : "movie", id };
    })
    .filter((s) => s.kind === "tv" && /^[1-9]\d{0,9}$/.test(s.id))
    .slice(0, 12);

  if (!showIds.length) {
    return Response.json({ entries: [] as CalendarEntry[], horizon: { days: horizonDays } }, { headers: { "cache-control": "no-store" } });
  }

  const entries: CalendarEntry[] = [];
  await Promise.allSettled(
    showIds.map(async (show) => {
      const detail = await tmdbFetchLocalized<{
        id: number; name?: string; title?: string; number_of_seasons?: number; external_ids?: { imdb_id?: string }; last_episode_to_air?: Record<string, unknown>;
      }>(`/tv/${show.id}`, { params: { append_to_response: "external_ids" }, ttl: 900 });
      const title = detail.name || detail.title || "";
      const imdb = detail.external_ids?.imdb_id;

      // TVmaze: următorul episod (program real)
      if (imdb) {
        const maze = await tvmazeScheduleByImdb(imdb);
        if (maze?.nextEpisode && maze.nextEpisode.airdate) {
          const air = new Date(maze.nextEpisode.airdate);
          if (air >= new Date(from.toDateString()) && air <= to) {
            entries.push({
              kind: "tv",
              id: detail.id,
              title,
              season: maze.nextEpisode.season,
              episode: maze.nextEpisode.number,
              episodeName: maze.nextEpisode.name || `Episodul ${maze.nextEpisode.number}`,
              air_date: maze.nextEpisode.airdate,
              still_path: null,
              source: "tvmaze",
            });
          }
        }
      }

      // TMDB: ultimul episod difuzat (pentru context calendar)
      const last = detail.last_episode_to_air as { air_date?: string; season_number?: number; episode_number?: number; name?: string; still_path?: string } | undefined;
      if (last?.air_date) {
        const air = new Date(last.air_date);
        const weekAgo = new Date(Date.now() - 7 * 86400000);
        if (air >= weekAgo && air <= to) {
          entries.push({
            kind: "tv",
            id: detail.id,
            title,
            season: last.season_number || 1,
            episode: last.episode_number || 1,
            episodeName: last.name || `Episodul ${last.episode_number}`,
            air_date: last.air_date,
            still_path: (last.still_path as string) || null,
            source: "tmdb",
          });
        }
      }
    })
  );

  entries.sort((a, b) => a.air_date.localeCompare(b.air_date));
  return Response.json({ entries, horizon: { days: horizonDays } }, { headers: { "cache-control": "no-store" } });
}
