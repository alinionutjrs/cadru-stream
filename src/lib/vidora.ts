/**
 * Rezolvatorul VidSpark (MoviesAPI / vidora) — a doua sursă nativă a playerului.
 *
 * API-ul public al frontend-ului providerului (`/api/vidora/v1/...`, antet
 * `x-player-key` public în bundle-ul lor) returnează master-e HLS2 directe plus
 * track-uri WebVTT proprii. Îl consumăm ca orice sursă: cerere server-side cu
 * cache agresiv (providerul limitează rata), semnare prin proxy cu mod „vidora"
 * (refererul CDNs-urilor lor), fallback pe celelalte surse la orice eșec.
 */

import { withUpstreamSlot } from "./proxy-guard";

const VIDORA_BASE = (process.env.VIDORA_BASE_URL || "https://moviesapi.to").replace(/\/+$/, "");
const VIDORA_KEY = process.env.VIDORA_PLAYER_KEY || "3a67e8866ae1d2bb9e81fe7f73315a56eb3bdf5e3e755c7554c8be6910aa6b13";
const REQUEST_TIMEOUT_MS = 8000;
const SUCCESS_TTL_MS = 30 * 60 * 1000;
const NEGATIVE_TTL_MS = 3 * 60 * 1000;

export interface VidoraCaption {
  url: string;
  language: string;
  label: string;
}

export interface VidoraResult {
  playlist: string;
  captions: VidoraCaption[];
}

interface VidoraTrack {
  file?: string;
  label?: string;
  language?: string;
  lang?: string;
}

interface VidoraSource {
  url?: string;
  source?: string;
  quality?: string;
  tracks?: VidoraTrack[];
}

interface VidoraPayload {
  result?: boolean;
  title?: string;
  sources?: VidoraSource[];
}

const LABEL_TO_LANG: Record<string, string> = {
  english: "en", romanian: "ro", română: "ro", italian: "it", spanish: "es", français: "fr",
  french: "fr", german: "de", deutsch: "de", turkish: "tr", arabic: "ar", russian: "ru",
  portuguese: "pt", hungarian: "hu", greek: "el", dutch: "nl", polish: "pl", ukrainian: "uk",
  bulgarian: "bg", czech: "cs", serbian: "sr", croatian: "hr", slovak: "sk", hebrew: "he",
};

function langFromTrack(t: VidoraTrack): string {
  const raw = (t.language || t.lang || t.label || "").trim().toLowerCase();
  if (/^[a-z]{2}(-[a-z0-9]{2,8})?$/.test(raw)) return raw.slice(0, 5);
  return LABEL_TO_LANG[raw] || "und";
}

/** Parsare pură (testabilă): extrage playlistul + track-urile din payloadul vidora. */
export function parseVidoraPayload(data: VidoraPayload | null): VidoraResult | null {
  if (!data || data.result !== true || !Array.isArray(data.sources)) return null;
  const source =
    data.sources.find((s) => typeof s.url === "string" && /\.m3u8(\?|$)/i.test(s.url)) ||
    data.sources.find((s) => typeof s.url === "string" && (s.url || "").startsWith("http"));
  if (!source?.url) return null;
  const captions: VidoraCaption[] = [];
  const seen = new Set<string>();
  for (const t of source.tracks || []) {
    const url = (t.file || "").trim();
    if (!url.startsWith("http") || seen.has(url)) continue;
    seen.add(url);
    const lang = langFromTrack(t);
    const label = (t.label || t.language || lang).toString().slice(0, 40);
    captions.push({ url, language: lang, label: `${label} · VidSpark` });
  }
  return { playlist: source.url, captions };
}

const cache = new Map<string, { at: number; data: VidoraResult | null }>();

export function vidoraCacheClear(): void {
  cache.clear();
}

export async function vidoraResolve(
  kind: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<VidoraResult | null> {
  const cacheKey = `${kind}:${tmdbId}:${season || ""}:${episode || ""}`;
  const hit = cache.get(cacheKey);
  if (hit) {
    const ttl = hit.data ? SUCCESS_TTL_MS : NEGATIVE_TTL_MS;
    if (Date.now() - hit.at < ttl) return hit.data ? { ...hit.data } : null;
  }
  const path =
    kind === "tv"
      ? `/api/vidora/v1/tv/${tmdbId}/${season || "1"}/${episode || "1"}`
      : `/api/vidora/v1/movie/${tmdbId}`;
  const result = await withUpstreamSlot("resolve", async (): Promise<VidoraResult | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${VIDORA_BASE}${path}`, {
        headers: {
          "x-player-key": VIDORA_KEY,
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
          referer: "https://moviesapi.to/",
          origin: "https://moviesapi.to",
          accept: "application/json",
        },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = (await res.json().catch(() => null)) as VidoraPayload | null;
      return parseVidoraPayload(data);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }, 8);
  cache.set(cacheKey, { at: Date.now(), data: result });
  return result ? { ...result } : null;
}
