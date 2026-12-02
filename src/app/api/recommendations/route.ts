import { NextRequest } from "next/server";
import { z } from "zod";
import { parseQuery, rateLimit, clientIp, jsonError } from "@/lib/api-guard";
import { getSimilar, type MediaItem } from "@/lib/catalog";
import { tmdbList } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

const schema = z.object({
  kind: z.enum(["movie", "tv"]).optional(),
  basedOn: z.string().optional().default(""), // "movie:123,tv:456"
  limit: z.string().regex(/^\d{1,2}$/).optional().default("12"),
  exclude: z.string().optional().default(""), // §9.32: "movie:123,tv:456" — exclud deja-vizionate
});

/**
 * RecommendationService — recomandări bazate pe titlurile din istoricul
 * profilului (TMDB recommendations), cu diversificare pe genuri și fallback
 * la tendințe când nu există istoric.
 */
export async function GET(request: NextRequest) {
  if (!rateLimit(`recommendations:${clientIp(request)}`, 30, 60_000)) {
    return jsonError("Limită cereri atinsă temporar.", 429);
  }
  const parsed = await parseQuery(request, schema);
  if (!parsed.data) return parsed.error;
  const { kind, basedOn, limit } = parsed.data;
  const exclude = new Set(
    parsed.data.exclude
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
  );
  const max = Number(limit);

  try {
    const seeds = basedOn
      .split(",")
      .map((token) => token.trim())
      .filter(Boolean)
      .map((token) => {
        const [seedKind, seedId] = token.split(":");
        return { kind: seedKind === "tv" ? "tv" : "movie", id: seedId };
      })
      .filter((s) => /^[1-9]\d{0,9}$/.test(s.id))
      .slice(0, 6);

    if (!seeds.length) {
      const fallback = await tmdbList(kind === "tv" ? "/trending/tv/week" : "/trending/movie/week", {}, 600);
      return Response.json({ results: fallback.slice(0, max), personalized: false }, { headers: { "cache-control": "private, max-age=120" } });
    }

    const perSeed = Math.max(4, Math.ceil(max / Math.min(seeds.length, 3)) + 2);
    const groups = await Promise.allSettled(
      seeds.slice(0, 3).map((seed) => getSimilar(seed.kind as "movie" | "tv", seed.id))
    );
    const seen = new Set<string>();
    const results: MediaItem[] = [];
    const lists = groups.map((g) => (g.status === "fulfilled" ? g.value : [])).filter((l) => l.length);
    const rotate = lists.map((list, idx) => [...list.slice(idx), ...list.slice(0, idx)]);
    for (let i = 0; i < perSeed; i++) {
      for (const list of rotate) {
        const item = list[i];
        if (!item) continue;
        const key = `${item.kind}:${item.id}`;
        if (seen.has(key) || exclude.has(key)) continue;
        seen.add(key);
        results.push(item);
        if (results.length >= max) break;
      }
      if (results.length >= max) break;
    }
    if (!results.length) {
      const fallback = await tmdbList("/trending/all/week", {}, 600);
      return Response.json({ results: fallback.slice(0, max), personalized: false }, { headers: { "cache-control": "private, max-age=120" } });
    }
    return Response.json({ results, personalized: true }, { headers: { "cache-control": "private, max-age=120" } });
  } catch {
    return jsonError("Recomandările nu sunt disponibile momentan.", 502);
  }
}
