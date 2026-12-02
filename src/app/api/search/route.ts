import { NextRequest } from "next/server";
import { z } from "zod";
import { parseQuery, rateLimit, clientIp, jsonError } from "@/lib/api-guard";
import { getPersonTitles, searchMulti, searchPersons } from "@/lib/catalog";

export const dynamic = "force-dynamic";

const schema = z.object({
  q: z.string().min(1).max(120).optional(),
  type: z.enum(["movie", "tv", "multi"]).optional().default("multi"),
  person: z.string().regex(/^[1-9]\d{0,9}$/).optional(), // §9.32: titlurile unui actor
});

export async function GET(request: NextRequest) {
  if (!rateLimit(`search:${clientIp(request)}`, 45, 60_000)) {
    return jsonError("Căutare limitată temporar.", 429);
  }
  const parsed = await parseQuery(request, schema);
  if (!parsed.data) return parsed.error;

  try {
    // mod "titlurile actorului": /api/search?person=ID
    if (parsed.data.person) {
      const results = await getPersonTitles(parsed.data.person);
      return Response.json({ results }, { headers: { "cache-control": "private, max-age=60" } });
    }
    if (!parsed.data.q) return jsonError("Q sau person este obligatoriu.", 400);
    const results = await searchMulti(parsed.data.q, parsed.data.type);
    // Nightflix: căutarea potrivește și actori — trimitem top persoane pentru chips
    const persons = parsed.data.type === "multi" ? await searchPersons(parsed.data.q).catch(() => []) : [];
    return Response.json({ results, persons }, { headers: { "cache-control": "private, max-age=60" } });
  } catch {
    return jsonError("Căutarea nu este disponibilă momentan.", 502);
  }
}
