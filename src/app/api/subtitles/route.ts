import { NextRequest } from "next/server";
import { z } from "zod";
import { parseQuery, rateLimit, clientIp, jsonError } from "@/lib/api-guard";
import { searchSubtitles } from "@/lib/subtitles";

export const dynamic = "force-dynamic";

const schema = z.object({
  type: z.enum(["movie", "tv"]),
  id: z.string().regex(/^[1-9]\d{0,9}$/),
  s: z.string().regex(/^\d{1,3}$/).optional(),
  e: z.string().regex(/^[1-9]\d{0,2}$/).optional(),
  imdb: z.string().regex(/^tt\d{1,12}$/).optional(),
});

export async function GET(request: NextRequest) {
  if (!rateLimit(`subtitles:${clientIp(request)}`, 20, 60_000)) {
    return jsonError("Căutarea subtitrărilor este limitată temporar.", 429);
  }
  const parsed = await parseQuery(request, schema);
  if (!parsed.data) return parsed.error;
  const { type, id, s, e, imdb } = parsed.data;

  try {
    const result = await searchSubtitles({ type, tmdbId: id, imdbId: imdb, season: s, episode: e });
    return Response.json(
      {
        captions: result.captions.map((c) => ({ url: c.url, lang: c.lang, label: c.label })),
        romanianAvailable: result.romanianAvailable,
        providers: result.providers,
        providersMissingKeys: result.providersMissingKeys,
      },
      { headers: { "cache-control": "no-store" } }
    );
  } catch {
    return jsonError("Căutarea subtitrărilor a eșuat. Reîncearcă.", 502);
  }
}
