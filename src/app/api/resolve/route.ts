import { NextRequest } from "next/server";
import { z } from "zod";
import { parseQuery, rateLimit, clientIp, jsonError } from "@/lib/api-guard";
import { resolveNative, type ResolveResult } from "@/lib/resolve";
import { recordSourceResult } from "@/lib/source-stats";

export const dynamic = "force-dynamic";

const schema = z.object({
  type: z.enum(["movie", "tv"]),
  id: z.string().regex(/^[1-9]\d{0,9}$/),
  s: z.string().regex(/^\d{1,3}$/).optional().default("1"),
  e: z.string().regex(/^[1-9]\d{0,2}$/).optional().default("1"),
  provider: z.enum(["wing", "vidora"]).optional(),
});

export async function GET(request: NextRequest) {
  if (!rateLimit(`resolve:${clientIp(request)}`, 30, 60_000)) {
    return jsonError("Prea multe cereri de rezolvare. Reia în câteva secunde.", 429);
  }
  const parsed = await parseQuery(request, schema);
  if (!parsed.data) return parsed.error;
  const { type, id, s, e, provider } = parsed.data;

  try {
    const result: ResolveResult = await resolveNative(type, id, s, e, provider ? { only: provider } : undefined);
    recordSourceResult(result.server, result.streams.length > 0);
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return jsonError("Rezolvarea surselor a eșuat. Selectează un player embed.", 502, {
      streams: [],
      captions: [],
      server: "nebula",
      attempts: ["nebula"],
      detail: error instanceof Error ? error.message.slice(0, 120) : undefined,
    });
  }
}
