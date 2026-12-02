/**
 * Registry-ul de servere CADRU — contract păstrat identic cu aplicația originală.
 *
 * REGULA ABSOLUTĂ: identificatorii, URL-urile, endpoint-urile, mecanismele de
 * încărcare, ordinea implicită și logica de failover NU se schimbă.
 * Aliasurile premium sunt doar prezentare vizuală (ServerPresentationRegistry),
 * separate de ID-urile reale și reversibile.
 */

export type MediaKind = "movie" | "tv";

export interface ServerSource {
  id: string;
  label: string;
  group: "existing" | "cinejoymovies" | "native";
}

/** Ordinea și lista exactă din aplicația originală. */
export const SERVER_SOURCES: readonly ServerSource[] = [
  { id: "vidsrc", label: "VidSrc", group: "existing" },
  { id: "autoembed", label: "AutoEmbed", group: "existing" },
  { id: "vidy", label: "Vidy · Server 1", group: "cinejoymovies" },
  { id: "moviesapi", label: "MoviesAPI · Server 2", group: "cinejoymovies" },
  { id: "embedwave", label: "EmbedWave · Server 3", group: "cinejoymovies" },
  { id: "vidcore", label: "Vidcore · Server 4", group: "cinejoymovies" },
  { id: "vidrift", label: "Vidrift · Server 5", group: "cinejoymovies" },
  { id: "viduki", label: "Viduki · Server 6", group: "cinejoymovies" },
] as const;

export const EMBED_IDS: readonly string[] = SERVER_SOURCES.map((s) => s.id);

/** Surse native (player HLS propriu) + intrări legacy păstrate pentru compatibilitate. */
export const NATIVE_IDS = ["wing", "direct"] as const;
export const LEGACY_EXTRA_EMBEDS = ["vidking"] as const;

/** Toate ID-urile de sursă valide, în ordinea originală: vidking, cele 8, wing, direct.
 *  "vidfast" (§9.32, sursă adăugată la cerere după Nightflix) e opțiune suplimentară în afara
 *  failover-ului implicit — exact ca vidking: nu schimbă ordinea automată a celor 8. */
export const ALL_SOURCE_IDS: readonly string[] = [
  "vidking",
  ...EMBED_IDS,
  "vidfast",
  ...NATIVE_IDS,
];

export function isKnownSource(id: string): boolean {
  return typeof id === "string" && ALL_SOURCE_IDS.includes(id);
}

export function isEmbedSource(id: string): boolean {
  return EMBED_IDS.includes(id) || id === "vidking" || id === "vidfast";
}

export function isCinejoySource(id: string): boolean {
  return SERVER_SOURCES.some((s) => s.id === id && s.group === "cinejoymovies");
}

export function validateEmbedOrder(order: unknown): order is string[] {
  return (
    Array.isArray(order) &&
    [EMBED_IDS.length, EMBED_IDS.length + 1].includes(order.length) &&
    new Set(order).size === order.length &&
    EMBED_IDS.every((id) => order.includes(id)) &&
    order.every((id) => id === "vidking" || (typeof id === "string" && isEmbedSource(id)))
  );
}

/**
 * Constructorul de URL embed — identic caracter cu caracter cu originalul.
 * Nu se schimbă niciun endpoint, niciun query param.
 */
export function buildEmbedUrl(
  source: string,
  kind: MediaKind,
  tmdbId: string,
  season = "1",
  episode = "1",
  progressSeconds = 0
): string | undefined {
  if (!/^[1-9]\d{0,9}$/.test(tmdbId) || !["movie", "tv"].includes(kind) || !isEmbedSource(source)) {
    return undefined;
  }
  if (kind === "tv" && (!/^\d{1,3}$/.test(season) || !/^[1-9]\d{0,2}$/.test(episode))) {
    return undefined;
  }
  const path = kind === "movie" ? `movie/${tmdbId}` : `tv/${tmdbId}/${season}/${episode}`;
  switch (source) {
    case "vidsrc":
      return (
        "https://vidsrc.net/embed/" +
        (kind === "movie" ? path : `tv?${new URLSearchParams({ tmdb: tmdbId, season, episode })}`)
      );
    case "autoembed":
      return `https://player.autoembed.cc/embed/${path}`;
    case "vidking":
      return `https://vidking.net/embed/${path}`;
    case "vidfast": {
      // VidFast (vidfast.vc) — sursa built-in din Nightflix; pattern URL identic:
      // movie -> /movie/{id}?autoPlay=true ; tv -> /tv/{id}/{sezon}/{episod}
      // startAt = secunde de la care se reia (resume, pattern Nightflix; doar vidfast)
      const startAt = Number.isFinite(progressSeconds) && progressSeconds > 10 ? Math.floor(progressSeconds) : 0;
      if (kind === "movie") return `https://vidfast.vc/movie/${tmdbId}?autoPlay=true${startAt ? `&startAt=${startAt}` : ""}`;
      return `https://vidfast.vc/tv/${tmdbId}/${season}/${episode}${startAt ? `?startAt=${startAt}` : ""}`;
    }
    case "vidy":
      return `https://www.vidy.st/${path}?autoplay=true`;
    case "moviesapi":
      return `https://moviesapi.to/${path}`;
    case "embedwave":
      return `https://embedwave.cc/embed/${path}`;
    case "vidcore":
      return `https://vidcore.org/embed/${path}?autoplay=true`;
    case "vidrift":
      return `https://embed.vidrift.net/embed/${path}`;
    case "viduki":
      return `https://www.viduki.net/1/${path}`;
    default:
      return undefined;
  }
}

/** Failover în cadrul grupului — logică identică cu originalul. */
export function nextEmbedAfter(
  current: string,
  failed: Set<string>,
  order: readonly string[] = EMBED_IDS
): string | null {
  const known = order.filter(isEmbedSource);
  const pool = isCinejoySource(current) ? known.filter(isCinejoySource) : known;
  const idx = pool.findIndex((id) => id === current);
  for (let step = 1; step <= pool.length; step++) {
    const next = pool[(idx + step) % pool.length];
    if (next !== current && !failed.has(next)) return next;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Prezentare premium (aliasuri) — DOAR UI, reversibil, nu afectează  */
/* backendul. Numărul de surse se calculează din structura reală.     */
/* ------------------------------------------------------------------ */

export interface ServerPresentation {
  alias: string;
  realName: string;
  variants: string[];
  native?: boolean;
  note?: string;
}

function countVariants(id: string): string[] {
  // Structura reală: fiecare furnizor are exact un endpoint în registry.
  // Dacă registry-ul va primi variante suplimentare (URL-uri mirror reale),
  // numărul afișat crește automat din această funcție.
  return [id];
}

export const SERVER_PRESENTATION: Record<string, ServerPresentation> = {
  vidsrc: { alias: "Orion", realName: "VidSrc", variants: countVariants("vidsrc") },
  autoembed: { alias: "Atlas", realName: "AutoEmbed", variants: countVariants("autoembed") },
  vidy: { alias: "Vega", realName: "Vidy", variants: countVariants("vidy") },
  moviesapi: { alias: "Lyra", realName: "MoviesAPI", variants: countVariants("moviesapi") },
  embedwave: { alias: "Apollo", realName: "EmbedWave", variants: countVariants("embedwave") },
  vidcore: { alias: "Sirius", realName: "Vidcore", variants: countVariants("vidcore") },
  vidrift: { alias: "Phoenix", realName: "Vidrift", variants: countVariants("vidrift") },
  viduki: { alias: "Nova", realName: "Viduki", variants: countVariants("viduki") },
  vidking: { alias: "Vidking", realName: "Vidking", variants: countVariants("vidking") },
  vidfast: { alias: "VidFast", realName: "VidFast · vidfast.vc", variants: countVariants("vidfast") },
  wing: {
    alias: "Wing",
    realName: "Wing HLS",
    variants: ["nebula", "lisbon", "athens", "solara"],
    native: true,
    note: "Stream nativ cu subtitrări integrate",
  },
  direct: { alias: "Direct", realName: "Direct", variants: ["direct"], native: true },
};

export function presentServer(id: string): ServerPresentation {
  return (
    SERVER_PRESENTATION[id] ?? {
      alias: id,
      realName: id,
      variants: countVariants(id),
    }
  );
}

/** Ordine implicită de failover pentru embeduri (identică cu originalul). */
export const DEFAULT_EMBED_ORDER: string[] = [...EMBED_IDS];
