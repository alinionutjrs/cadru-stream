import { cacheStats } from "@/lib/tmdb";
import { bucketStats } from "@/lib/proxy-guard";
import { getSourceStats } from "@/lib/source-stats";

export const dynamic = "force-dynamic";

/**
 * /api/health — contract păstrat din aplicația originală: stare catalog,
 * cache, limite upstream și statistici pentru serverele Wing interne.
 */
export async function GET() {
  const resolve = bucketStats("resolve");
  const media = bucketStats("media");
  return Response.json(
    {
      catalog: !!process.env.TMDB_API_KEY,
      build: process.env.VERCEL_DEPLOYMENT_URL || "local",
      at: Date.now(),
      upstream: {
        active: resolve.active + media.active,
        queued: resolve.queued + media.queued,
      },
      cache: cacheStats(),
      limits: {
        active: { metadata: 0, resolve: resolve.active, media: media.active, telemetry: 0, health: 1 },
        buckets: 2,
        scope: "current-node-instance",
      },
      scope: "current-node-instance",
      startedAt: Math.floor(process.uptime() ? Date.now() - process.uptime() * 1000 : Date.now()),
      requests: {},
      sources: getSourceStats(),
      client: {},
      providers: {
        subtitles: {
          active: ["OpenSubtitles v3 (Stremio)"],
          requireKeys: {
            OPENSUBTITLES_API_KEY: !!process.env.OPENSUBTITLES_API_KEY,
            SUBDL_API_KEY: !!process.env.SUBDL_API_KEY,
            SUBS_RO_API_KEY: !!process.env.SUBS_RO_API_KEY,
          },
        },
        catalog: {
          tmdb: !!process.env.TMDB_API_KEY,
          tvmaze: true,
          anilist: true,
          external: {
            OMDB_API_KEY: !!process.env.OMDB_API_KEY,
            TVDB_API_KEY: !!process.env.TVDB_API_KEY,
            TRAKT_CLIENT_ID: !!process.env.TRAKT_CLIENT_ID,
            SIMKL_CLIENT_ID: !!process.env.SIMKL_CLIENT_ID,
            FANART_API_KEY: !!process.env.FANART_API_KEY,
            MDBLIST_API_KEY: !!process.env.MDBLIST_API_KEY,
            WATCHMODE_API_KEY: !!process.env.WATCHMODE_API_KEY,
            STREAMING_AVAILABILITY_API_KEY: !!process.env.STREAMING_AVAILABILITY_API_KEY,
          },
        },
      },
    },
    { headers: { "cache-control": "no-store" } }
  );
}
