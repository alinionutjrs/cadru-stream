/**
 * CatalogService — agregator de catalog.
 * TMDB = identificator principal. TVmaze (fără cheie) pentru episoade/program.
 * AniList (GraphQL public, fără cheie) pentru anime. Alți furnizori (OMDb,
 * TVDB, Trakt, Simkl, Fanart, MDBList, Watchmode, Streaming Availability)
 * sunt adaptoare pregătite, neactivate până există chei de API.
 */

import { tmdbFetch, tmdbFetchLocalized, normalizeItem, dedupeItems, type MediaItem, type MediaKind } from "./tmdb";

export type { MediaItem, MediaKind };

export interface TitleDetail extends MediaItem {
  runtime?: number | null;
  episode_run_time?: number[];
  genres: { id: number; name: string }[];
  tagline?: string;
  status?: string;
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: SeasonSummary[];
  imdb_id?: string | null;
  cast: CastMember[];
  crew?: { id: number; name: string; job: string }[];
  trailerKey?: string | null;
  logos?: { ro: string | null; en: string | null };
}

export interface SeasonSummary {
  id: number;
  name: string;
  season_number: number;
  episode_count: number;
  poster_path: string | null;
  air_date: string | null;
}

export interface CastMember {
  id: number;
  name: string;
  character?: string;
  profile_path: string | null;
}

interface RawTitle {
  id: number;
  title?: string; name?: string; original_title?: string; original_name?: string;
  overview?: string; poster_path?: string | null; backdrop_path?: string | null;
  release_date?: string; first_air_date?: string; vote_average?: number; vote_count?: number;
  genre_ids?: number[]; runtime?: number | null; episode_run_time?: number[];
  genres?: { id: number; name: string }[]; tagline?: string; status?: string;
  number_of_seasons?: number; number_of_episodes?: number;
  seasons?: (SeasonSummary & { season_number: number })[];
  external_ids?: { imdb_id?: string | null };
  credits?: { cast?: RawCast[]; crew?: { id: number; name: string; job: string }[] };
  videos?: { results?: { key: string; type: string; site: string; official?: boolean; published_at?: string }[] };
  images?: { logos?: { file_path: string; iso_639_1: string | null }[] };
  recommendations?: { results?: Record<string, unknown>[] };
  similar?: { results?: Record<string, unknown>[] };
}
interface RawCast { id: number; name: string; character?: string; profile_path?: string | null; order?: number }

async function fetchTitleDetail(kind: MediaKind, id: string): Promise<TitleDetail> {
  const append = [
    "credits", "videos", "external_ids",
    ...(kind === "tv" ? ["seasons"] : []),
    "images",
  ].join(",");
  const ro = await tmdbFetchLocalized<RawTitle>(`/${kind}/${id}`, {
    params: { append_to_response: append },
    ttl: 600,
    language: "ro-RO",
  });

  const base = normalizeItem(ro as unknown as Record<string, unknown>, kind);
  const cast: CastMember[] = (ro.credits?.cast || []).slice(0, 18).map((c) => ({
    id: c.id,
    name: c.name,
    character: c.character,
    profile_path: c.profile_path ?? null,
  }));
  const official = (ro.videos?.results || [])
    .filter((v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser"));
  official.sort((a, b) => Number(b.official || false) - Number(a.official || false));
  const trailerKey = official[0]?.key ?? null;

  const logosRaw = ro.images?.logos || [];
  const roLogo = logosRaw.find((l) => l.iso_639_1 === "ro") || logosRaw.find((l) => l.iso_639_1 === null) || null;
  const enLogo = logosRaw.find((l) => l.iso_639_1 === "en") || null;

  return {
    ...base,
    runtime: ro.runtime ?? null,
    episode_run_time: ro.episode_run_time,
    genres: ro.genres || [],
    tagline: ro.tagline || undefined,
    status: ro.status,
    number_of_seasons: ro.number_of_seasons,
    number_of_episodes: ro.number_of_episodes,
    seasons: ro.seasons?.filter((s) => s.season_number > 0).map((s) => ({
      id: s.id, name: s.name, season_number: s.season_number,
      episode_count: s.episode_count, poster_path: s.poster_path ?? null, air_date: s.air_date ?? null,
    })),
    imdb_id: ro.external_ids?.imdb_id ?? null,
    cast,
    crew: (ro.credits?.crew || []).slice(0, 8).map((c) => ({ id: c.id, name: c.name, job: c.job })),
    trailerKey,
    logos: {
      ro: roLogo ? `https://image.tmdb.org/t/p/w500${roLogo.file_path}` : null,
      en: enLogo ? `https://image.tmdb.org/t/p/w500${enLogo.file_path}` : null,
    },
  } as TitleDetail;
}

export async function getTitle(kind: MediaKind, id: string): Promise<TitleDetail> {
  if (!/^[1-9]\d{0,9}$/.test(id)) throw new Error("ID invalid");
  return fetchTitleDetail(kind, id);
}

export async function getSimilar(kind: MediaKind, id: string): Promise<MediaItem[]> {
  const data = await tmdbFetch<{ results?: Record<string, unknown>[] }>(`/${kind}/${id}/recommendations`, { ttl: 600 });
  return dedupeItems((data.results || []).map((r) => normalizeItem(r, kind))).slice(0, 12);
}

export async function searchMulti(query: string, kind: "movie" | "tv" | "multi" = "multi"): Promise<MediaItem[]> {
  if (!query.trim() || query.length > 120) return [];
  const data = await tmdbFetch<{ results?: Record<string, unknown>[] }>("/search/multi", {
    params: { query, include_adult: "false" },
    ttl: 60,
  });
  let items = (data.results || [])
    .filter((r) => r.media_type === "movie" || r.media_type === "tv" || (kind !== "multi" && r.media_type === undefined))
    .map((r) => normalizeItem(r));
  if (kind !== "multi") items = items.filter((i) => i.kind === kind);
  return dedupeItems(items).slice(0, 30);
}

/* --------------------------- Căutare pe actori (§9.32, Nightflix) --------------------------- */

export interface SearchPerson {
  id: number;
  name: string;
  profile_path: string | null;
  department: string;
}

/** Caută persoane (actori/regizori) pe TMDB /search/multi — interfața Nightflix caută și pe actori. */
export async function searchPersons(query: string, limit = 3): Promise<SearchPerson[]> {
  if (!query.trim() || query.length > 120) return [];
  const data = await tmdbFetch<{ results?: Record<string, unknown>[] }>("/search/multi", {
    params: { query, include_adult: "false" },
    ttl: 60,
  });
  return (data.results || [])
    .filter((r) => r.media_type === "person" && typeof r.name === "string")
    .slice(0, limit)
    .map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      profile_path: (r.profile_path as string | null) ?? null,
      department: (r.known_for_department as string | undefined) || "Acting",
    }))
    .filter((p) => /^[1-9]\d{0,9}$/.test(String(p.id)));
}

/** Titlurile în care joacă o persoană (combined_credits, doar roluri de distribuție). */
export async function getPersonTitles(personId: string): Promise<MediaItem[]> {
  if (!/^[1-9]\d{0,9}$/.test(personId)) return [];
  const data = await tmdbFetch<{ cast?: Record<string, unknown>[] }>(`/person/${personId}/combined_credits`, { ttl: 600 });
  const items = (data.cast || [])
    .filter((c) => c.media_type === "movie" || c.media_type === "tv")
    .map((c) => normalizeItem(c))
    .sort((a, b) => (b.vote_count || 0) * (b.vote_average || 0) - (a.vote_count || 0) * (a.vote_average || 0));
  return dedupeItems(items).slice(0, 24);
}

/* ------------------------------ TVmaze ------------------------------ */

export interface EpisodeInfo {
  id: number;
  season: number;
  number: number;
  name: string;
  air_date: string | null;
  overview: string;
  still_path: string | null;
  runtime: number | null;
  vote_average?: number;
}

export async function getSeasonEpisodes(kind: MediaKind, tmdbId: string, season: number): Promise<EpisodeInfo[]> {
  if (kind !== "tv") return [];
  const data = await tmdbFetch<{ episodes?: Record<string, unknown>[] }>(`/tv/${tmdbId}/season/${season}`, { ttl: 600 });
  return (data.episodes || []).map((e) => ({
    id: Number(e.id),
    season: Number(e.season_number),
    number: Number(e.episode_number),
    name: (e.name as string) || `Episodul ${e.episode_number}`,
    air_date: (e.air_date as string) || null,
    overview: (e.overview as string) || "",
    still_path: (e.still_path as string) || null,
    runtime: (e.runtime as number) ?? null,
    vote_average: Number(e.vote_average ?? 0),
  }));
}

/** TVmaze: program TV pentru o zi (fără cheie). Necesită IMDb ID. */
export async function tvmazeScheduleByImdb(imdbId: string): Promise<{ nextEpisode?: { season: number; number: number; airdate: string; name: string } } | null> {
  try {
    const res = await fetch(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}`, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const show = (await res.json()) as { _embedded?: { nextepisode?: { season: number; number: number; airdate: string; name?: string } } };
    const next = show._embedded?.nextepisode;
    if (!next) return null;
    return { nextEpisode: { season: next.season, number: next.number, airdate: next.airdate, name: next.name || "" } };
  } catch {
    return null;
  }
}

/* ------------------------------ AniList ------------------------------ */

export interface AniListMedia { id: number; title: { romaji: string; english: string }; coverImage: { extraLarge?: string; large: string }; bannerImage: string | null; averageScore: number; seasonYear: number; description?: string }

export async function aniTrending(perPage = 18): Promise<AniListMedia[]> {
  const query = `query ($perPage: Int) { Page(page: 1, perPage: $perPage) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { id title { romaji english } coverImage { large } bannerImage averageScore seasonYear description(asHtml: false) } } }`;
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables: { perPage } }),
      signal: AbortSignal.timeout(9000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: { Page?: { media?: AniListMedia[] } } };
    return json.data?.Page?.media || [];
  } catch {
    return [];
  }
}

export interface AniListMediaFull extends AniListMedia {
  genres?: string[];
  episodes?: number | null;
  format?: string | null;
  status?: string | null;
}

/** Detalii anime după ID AniList (cu Data Cache — persistă între instanțe). */
export async function aniMedia(id: number): Promise<AniListMediaFull | null> {
  const query = `query ($id: Int) { Media(id: $id, type: ANIME) { id title { romaji english } coverImage { extraLarge large } bannerImage averageScore seasonYear description(asHtml: false) genres episodes format status } }`;
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables: { id } }),
      signal: AbortSignal.timeout(9000),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { Media?: AniListMediaFull } };
    return json.data?.Media || null;
  } catch {
    return null;
  }
}

/**
 * Adaptoare pregătite (neactivate până la configurarea cheilor):
 *   OMDb       — OMDB_API_KEY
 *   TheTVDB v4 — TVDB_API_KEY
 *   Trakt      — TRAKT_CLIENT_ID / TRAKT_CLIENT_SECRET
 *   Simkl      — SIMKL_CLIENT_ID
 *   Fanart.tv  — FANART_API_KEY
 *   MDBList    — MDBLIST_API_KEY
 *   Watchmode  — WATCHMODE_API_KEY
 *   Streaming Availability — STREAMING_AVAILABILITY_API_KEY
 * Toate își păstrează contractul așteptat (normalizeItem la intrare) și se
 * activează automat când variabila de mediu corespunzătoare este prezentă.
 */
export function enabledExternalProviders(): string[] {
  const env = process.env;
  const map: Record<string, string> = {
    omdb: "OMDB_API_KEY",
    tvdb: "TVDB_API_KEY",
    trakt: "TRAKT_CLIENT_ID",
    simkl: "SIMKL_CLIENT_ID",
    fanart: "FANART_API_KEY",
    mdblist: "MDBLIST_API_KEY",
    watchmode: "WATCHMODE_API_KEY",
    streamingAvailability: "STREAMING_AVAILABILITY_API_KEY",
  };
  return Object.entries(map).filter(([, key]) => !!env[key]).map(([name]) => name);
}
