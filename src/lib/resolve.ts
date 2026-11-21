/**
 * Rezolvatorul Wing — sursele native HLS (contract păstrat: streams[], captions[],
 * server, attempts cu numele interne nebula / lisbon / athens / solara).
 * Mecanismul upstream nu este modificat; adunarea se face prin adaptoare cu
 * timeout, iar eșecul degradează elegant spre playerul embed (failover existent).
 */

import { signProxyUrl } from "./signing";
import { assertAllowedUpstream, withUpstreamSlot } from "./proxy-guard";
import { wingResolve } from "./wing";
import { vidoraResolve } from "./vidora";

export interface ResolveOptions {
  /** Restrictionează pe un canal: „wing" sau „vidora" (rând din meniul Surse). */
  only?: "wing" | "vidora";
}

export interface ResolvedStream {
  url: string;
  format: "hls" | "mp4";
  label: string;
}

export interface ResolvedCaption {
  url: string;
  lang: string;
  label: string;
}

export interface ResolveResult {
  streams: ResolvedStream[];
  captions: ResolvedCaption[];
  server: string;
  attempts: string[];
}

export const WING_SERVERS = ["nebula", "lisbon", "athens", "solara"] as const;

interface WingAdapter {
  name: (typeof WING_SERVERS)[number];
  resolve(kind: "movie" | "tv", tmdbId: string, season: string, episode: string): Promise<{ streams: ResolvedStream[]; captions: ResolvedCaption[] } | null>;
}

const RESOLVE_TIMEOUT_MS = 8000;

/**
 * Adaptor generic pentru gazdele Wing: cere URL-ul HLS de la endpointul de
 * rezolvare configurabil (WING_RESOLVER_<NAME>_URL). Când variabila lipsește
 * sau upstreamul nu răspunde, adaptorul semnalează indisponibilitate — fără
 * să modifice mecanismul celorlalte surse.
 */
function hostAdapter(name: (typeof WING_SERVERS)[number]): WingAdapter {
  return {
    name,
    async resolve(kind, tmdbId, season, episode) {
      const resolverUrl =
        process.env[`WING_RESOLVER_${name.toUpperCase()}_URL` as keyof NodeJS.ProcessEnv] ||
        process.env.WING_RESOLVER_URL;
      if (!resolverUrl) return null;
      try {
        const url = new URL(resolverUrl);
        url.searchParams.set("type", kind);
        url.searchParams.set("id", tmdbId);
        if (kind === "tv") {
          url.searchParams.set("s", season);
          url.searchParams.set("e", episode);
        }
        assertAllowedUpstream(resolverUrl);
        const res = await fetch(url, {
          signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS),
          headers: { accept: "application/json" },
          cache: "no-store",
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          url?: string;
          streamUrl?: string;
          streams?: { url: string; format?: string; label?: string }[];
          captions?: { url: string; lang?: string; label?: string }[];
        };
        const rawStreams = data.streams?.length
          ? data.streams
          : data.url || data.streamUrl
            ? [{ url: (data.url || data.streamUrl) as string }]
            : [];
        const streams: ResolvedStream[] = rawStreams
          .filter((s) => s && typeof s.url === "string")
          .map((s) => ({
            url: signProxyUrl(s.url, s.url.includes(".mp4") && !s.url.includes(".m3u8") ? "seg" : "playlist"),
            format: (s.format as "hls" | "mp4") || (s.url.includes(".m3u8") ? "hls" : "mp4"),
            label: s.label || "Wing",
          }));
        const captions: ResolvedCaption[] = (data.captions || [])
          .filter((c) => c && typeof c.url === "string")
          .map((c) => ({
            url: signProxyUrl(c.url, "sub"),
            lang: (c.lang || "en").slice(0, 8),
            label: (c.label || c.lang || "").slice(0, 120),
          }));
        if (!streams.length) return null;
        return { streams, captions };
      } catch {
        return null;
      }
    },
  };
}

const wingAdapters: WingAdapter[] = WING_SERVERS.map(hostAdapter);

export async function resolveNative(
  kind: "movie" | "tv",
  tmdbId: string,
  season = "1",
  episode = "1",
  options?: ResolveOptions
): Promise<ResolveResult> {
  const attempts: string[] = [];
  const only = options?.only;
  return withUpstreamSlot(
    "resolve",
    async () => {
      // 1) Canalul nativ Wing (lane-uri ale gatewayului; sărite pe only=vidora).
      if (only !== "vidora" && process.env.WING_DISABLE !== "1") {
        const wingKind = kind === "tv" ? "series" : "movie";
        const wing = await wingResolve(wingKind, tmdbId, season, episode).catch(() => null);
        if (wing && wing.stream.playlist) {
          const stream = wing.stream;
          const isMp4 = stream.type === "mp4";
          const signed = signProxyUrl(stream.playlist, isMp4 ? "seg" : "playlist", undefined, { wing: true });
          const streams: ResolvedStream[] = [{
            url: signed,
            format: isMp4 ? "mp4" : "hls",
            label: `Wing · ${wing.lane}`,
          }];
          const captions: ResolvedCaption[] = stream.captions.map((c) => ({
            url: signProxyUrl(c.url, "sub", undefined, { wing: true }),
            lang: c.language,
            label: `${c.language.toUpperCase()} · Wing`,
          }));
          for (const lane of wing.attempts) attempts.push(lane);
          return { streams, captions, server: wing.lane, attempts };
        }
        for (const lane of wing?.attempts ?? []) attempts.push(lane);
      }

      // 2) Canalul nativ VidSpark (MoviesAPI / vidora; sărite pe only=wing).
      if (only !== "wing" && process.env.VIDORA_DISABLE !== "1") {
        attempts.push("vidora");
        const v = await vidoraResolve(kind === "tv" ? "tv" : "movie", tmdbId, season, episode).catch(() => null);
        if (v) {
          const streams: ResolvedStream[] = [{
            url: signProxyUrl(v.playlist, "playlist", undefined, { vidora: true }),
            format: "hls",
            label: "VidSpark (MoviesAPI)",
          }];
          const captions: ResolvedCaption[] = v.captions.map((c) => ({
            url: signProxyUrl(c.url, "sub", undefined, { vidora: true }),
            lang: c.language,
            label: c.label,
          }));
          return { streams, captions, server: "vidora", attempts };
        }
      }

      // 3) Fallback: adaptorii env-configurați (contract păstrat din v1).
      if (!only) {
        for (const adapter of wingAdapters) {
          attempts.push(adapter.name);
          try {
            const result = await adapter.resolve(kind, tmdbId, season, episode);
            if (result && result.streams.length) {
              return {
                streams: result.streams,
                captions: result.captions,
                server: adapter.name,
                attempts,
              };
            }
          } catch {
            // următorul server din lanț
          }
        }
      }
      return { streams: [], captions: [], server: attempts[0] || "nebula", attempts };
    },
    12
  );
}
