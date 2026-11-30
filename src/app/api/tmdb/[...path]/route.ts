import { NextRequest } from "next/server";
import { rateLimit, clientIp, jsonError } from "@/lib/api-guard";
import { tmdbFetch } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

/**
 * Proxy TMDB general (fără chei expuse în browser). Doar căi GET sigure.
 * Blochează căile cu parametri sensibili sau operații de scriere.
 */
const BLOCKED_PATH_PREFIXES = ["/account", "/auth", "/list/", "/watchlist"];

export async function GET(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (!rateLimit(`tmdb:${clientIp(request)}`, 120, 60_000)) {
    return jsonError("Limită cereri atinsă temporar.", 429);
  }
  const { path } = await ctx.params;
  const joined = "/" + path.map((p) => encodeURIComponent(p)).join("/");
  if (BLOCKED_PATH_PREFIXES.some((prefix) => joined.startsWith(prefix))) {
    return jsonError("Cale nepermisă.", 403);
  }
  if (path.some((segment) => !/^[\w\-.\[\]]{1,80}$/.test(segment))) {
    return jsonError("Cale invalidă.", 400);
  }
  const params = Object.fromEntries(new URL(request.url).searchParams.entries());
  try {
    const data = await tmdbFetch<unknown>(joined, { params, ttl: 300, language: "ro-RO" });
    return Response.json(data, { headers: { "cache-control": "public, s-maxage=120, stale-while-revalidate=600" } });
  } catch (error) {
    const status = error instanceof Error && "status" in error ? (error as { status?: number }).status ?? 502 : 502;
    return jsonError("TMDB nu răspunde corespunzător.", status);
  }
}
