import { NextRequest } from "next/server";
import { z } from "zod";
import { parseQuery, rateLimit, clientIp, jsonError } from "@/lib/api-guard";
import { searchMulti } from "@/lib/catalog";

export const dynamic = "force-dynamic";

const schema = z.object({
  q: z.string().min(1).max(120),
  type: z.enum(["movie", "tv", "multi"]).optional().default("multi"),
});

export async function GET(request: NextRequest) {
  if (!rateLimit(`search:${clientIp(request)}`, 45, 60_000)) {
    return jsonError("Căutare limitată temporar.", 429);
  }
  const parsed = await parseQuery(request, schema);
  if (!parsed.data) return parsed.error;

  try {
    const results = await searchMulti(parsed.data.q, parsed.data.type);
    return Response.json({ results }, { headers: { "cache-control": "private, max-age=60" } });
  } catch {
    return jsonError("Căutarea nu este disponibilă momentan.", 502);
  }
}
