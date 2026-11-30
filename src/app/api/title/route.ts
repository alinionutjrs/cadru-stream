import { NextRequest } from "next/server";
import { z } from "zod";
import { parseQuery, rateLimit, clientIp, jsonError } from "@/lib/api-guard";
import { getTitle, getSimilar } from "@/lib/catalog";

export const dynamic = "force-dynamic";

const schema = z.object({
  type: z.enum(["movie", "tv"]),
  id: z.string().regex(/^[1-9]\d{0,9}$/),
});

export async function GET(request: NextRequest) {
  if (!rateLimit(`title:${clientIp(request)}`, 60, 60_000)) {
    return jsonError("Limită cereri atinsă temporar.", 429);
  }
  const parsed = await parseQuery(request, schema);
  if (!parsed.data) return parsed.error;
  const { type, id } = parsed.data;

  try {
    const detail = await getTitle(type, id);
    const similar = await getSimilar(type, id).catch(() => []);
    return Response.json(
      {
        item: {
          id: detail.id,
          kind: detail.kind,
          title: detail.title,
          originalTitle: detail.originalTitle,
          overview: detail.overview,
          poster_path: detail.poster_path,
          backdrop_path: detail.backdrop_path,
          release_date: detail.release_date,
          vote_average: detail.vote_average,
          runtime: detail.runtime ?? null,
          episode_run_time: detail.episode_run_time,
          tagline: detail.tagline ?? null,
          status: detail.status ?? null,
          number_of_seasons: detail.number_of_seasons ?? null,
          number_of_episodes: detail.number_of_episodes ?? null,
          seasons: detail.seasons ?? [],
          imdb_id: detail.imdb_id ?? null,
          trailerKey: detail.trailerKey ?? null,
          logos: detail.logos ?? { ro: null, en: null },
        },
        genres: detail.genres,
        cast: detail.cast,
        crew: detail.crew ?? [],
        similar,
      },
      { headers: { "cache-control": "public, s-maxage=120, stale-while-revalidate=600" } }
    );
  } catch (error) {
    const status = error instanceof Error && "status" in error ? (error as { status?: number }).status ?? 502 : 502;
    return jsonError(status === 404 ? "Titlul nu a fost găsit." : "Detaliile titlului nu sunt disponibile momentan.", status);
  }
}
