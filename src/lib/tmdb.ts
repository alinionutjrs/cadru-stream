/**
 * TMDBClient — client TMDB v3 cu cache controlat, timeout, reîncercări și
 * localizare ro-RO cu fallback la engleză pentru câmpurile lipsă.
 * Reutilizează cheia TMDB_API_KEY existentă pe proiectul Vercel.
 */

import type { MediaKind } from "./servers";

const TMDB_BASE = "https://api.themoviedb.org/3";

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly upstream: string = "tmdb"
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

type CacheEntry = { value: unknown; expires: number };
const memoryCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 400;

export function cacheGet<T>(key: string): T | undefined {
  const e = memoryCache.get(key);
  if (!e) return undefined;
  if (e.expires < Date.now()) {
    memoryCache.delete(key);
    return undefined;
  }
  return e.value as T;
}

export function cacheSet(key: string, value: unknown, ttlSeconds: number): void {
  if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
}

export function cacheStats() {
  let bytes = 0;
  for (const [k, v] of memoryCache) bytes += k.length + JSON.stringify(v.value ?? null).length;
  return { entries: memoryCache.size, bytes, pending: 0 };
}

function apiKey(): string {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new UpstreamError("TMDB_API_KEY nu este configurat pe acest mediu.", 503);
  return key;
}

export interface TmdbFetchOptions {
  params?: Record<string, string | number | undefined>;
  ttl?: number;
  language?: string;
  timeoutMs?: number;
}

export async function tmdbFetch<T>(
  path: string,
  opts: TmdbFetchOptions = {}
): Promise<T> {
  const { params = {}, ttl = 300, language = "ro-RO", timeoutMs = 9000 } = opts;
  const cacheKey = `tmdb:${language}:${path}:${JSON.stringify(params)}`;
  const hit = cacheGet<T>(cacheKey);
  if (hit !== undefined) return hit;

  const url = new URL(TMDB_BASE + path);
  url.searchParams.set("api_key", apiKey());
  if (language && !("language" in params)) url.searchParams.set("language", language);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }

  let lastError: Error | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { accept: "application/json" },
        // Data Cache Next.js: răspunsul persistă pe CDN-ul Vercel între instanțe
        // (cold start rapid), TTL-ul in-memory rămâne cache L1.
        next: { revalidate: Math.min(Math.max(ttl, 60), 86400) },
      });
      if (res.status === 429) {
        const retry = Number(res.headers.get("retry-after") || "1");
        await new Promise((r) => setTimeout(r, Math.min(retry, 3) * 1000));
        continue;
      }
      if (!res.ok) {
        throw new UpstreamError(`TMDB ${res.status} la ${path}`, res.status);
      }
      const data = (await res.json()) as T;
      cacheSet(cacheKey, data, ttl);
      return data;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (err instanceof UpstreamError && err.status < 500 && err.status !== 429) throw err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 400));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new UpstreamError("TMDB indisponibil", 502);
}

/** Cerere în română cu fallback automat la engleză pentru obiecte cu overview/title. */
export async function tmdbFetchLocalized<T extends object>(
  path: string,
  opts: TmdbFetchOptions = {}
): Promise<T> {
  const ro = await tmdbFetch<T>(path, opts);
  const rec = ro as unknown as Record<string, unknown>;
  const hasEmpty =
    (rec.overview === "" || rec.overview === undefined) ||
    (rec.name === "" && rec.title === undefined) ||
    (rec.title === "" && rec.name === undefined);
  if (hasEmpty && !path.includes("/images")) {
    try {
      const en = (await tmdbFetch<T>(path, { ...opts, language: "en-US" })) as unknown as Record<string, unknown>;
      return {
        ...en,
        ...rec,
        overview: rec.overview || en.overview,
        title: rec.title || en.title,
        name: rec.name || en.name,
      } as unknown as T;
    } catch {
      return ro;
    }
  }
  return ro;
}

/* ------------------------------ Imagini ------------------------------ */

export const TMDB_IMG = "https://image.tmdb.org/t/p";

export function imageUrl(
  path: string | null | undefined,
  size: "w92" | "w154" | "w185" | "w300" | "w342" | "w500" | "w780" | "w1280" | "original" = "w780"
): string | null {
  if (!path) return null;
  return `${TMDB_IMG}/${size}${path}`;
}

/* --------------------------- Tipuri normalizate --------------------------- */

export interface MediaItem {
  id: number;
  kind: MediaKind;
  title: string;
  originalTitle?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  vote_average: number;
  vote_count?: number;
  genre_ids?: number[];
  popularity?: number;
}

export type { MediaKind } from "./servers";

const GENRE_MAP_RO: Record<number, string> = {
  28: "Acțiune", 12: "Aventuri", 16: "Animație", 35: "Comedie", 80: "Crimă",
  99: "Documentar", 18: "Dramă", 10751: "Familie", 14: "Fantasy", 36: "Istoric",
  27: "Horror", 10402: "Muzical", 9648: "Mister", 10749: "Romantic",
  878: "Science Fiction", 10770: "Film TV", 53: "Thriller", 10752: "Război",
  37: "Western", 10759: "Acțiune & Aventuri", 10762: "Copii", 10763: "Știri",
  10764: "Reality", 10765: "Sci-Fi & Fantasy", 10766: "Telenovelă",
  10767: "Talk", 10768: "Război & Politic",
};

export function genreNameRo(id: number): string {
  return GENRE_MAP_RO[id] ?? "Altul";
}

export function normalizeItem(raw: Record<string, unknown>, kind?: MediaKind): MediaItem {
  const resolvedKind: MediaKind = kind ?? (raw.media_type === "tv" || raw.first_air_date ? "tv" : "movie");
  const title =
    (raw.title as string) || (raw.name as string) || (raw.original_title as string) || (raw.original_name as string) || "";
  return {
    id: Number(raw.id),
    kind: resolvedKind,
    title,
    originalTitle: (raw.original_title as string) || (raw.original_name as string) || undefined,
    overview: (raw.overview as string) || "",
    poster_path: (raw.poster_path as string) || null,
    backdrop_path: (raw.backdrop_path as string) || null,
    release_date: (raw.release_date as string) || (raw.first_air_date as string) || "",
    vote_average: Number(raw.vote_average ?? 0),
    vote_count: Number(raw.vote_count ?? 0),
    genre_ids: (raw.genre_ids as number[]) || undefined,
    popularity: Number(raw.popularity ?? 0),
  };
}

export function dedupeItems(items: MediaItem[]): MediaItem[] {
  const seen = new Map<string, MediaItem>();
  for (const it of items) {
    const key = `${it.kind}:${it.id}`;
    if (!seen.has(key) && it.id > 0) seen.set(key, it);
  }
  return [...seen.values()];
}

/* ------------------------------ Queries ------------------------------ */

interface Paged<T> { results: T[]; page: number; total_pages: number; total_results: number }

export async function tmdbList(path: string, params: Record<string, string | number | undefined> = {}, ttl = 300): Promise<MediaItem[]> {
  const data = await tmdbFetch<Paged<Record<string, unknown>>>(path, { params, ttl });
  return dedupeItems((data.results || []).map((r) => normalizeItem(r)));
}

export const GENRES_MOVIE: { id: number; name: string }[] = Object.entries(GENRE_MAP_RO)
  .filter(([id]) => Number(id) <= 37)
  .map(([id, name]) => ({ id: Number(id), name }));

export const GENRES_TV: { id: number; name: string }[] = Object.entries(GENRE_MAP_RO)
  .map(([id, name]) => ({ id: Number(id), name }));
