/**
 * SubtitleProviderRegistry — agregator de subtitrări cu prioritate română.
 * Furnizorul activ fără cheie: OpenSubtitles v3 (Stremio) — confirmat funcțional.
 * Adaptoarele OpenSubtitles REST, SubDL și Subs.ro se activează automat când
 * există chei (OPENSUBTITLES_API_KEY / SUBDL_API_KEY / SUBS_RO_API_KEY).
 */

import { tmdbFetch } from "./tmdb";
import { dedupeCaptions, pickMandatoryCaption, roSourceNames } from "./subtitle-meta";

export { dedupeCaptions, pickMandatoryCaption, roSourceNames };
import { signProxyUrl } from "./signing";
import { assertAllowedUpstream } from "./proxy-guard";

export interface CaptionOption {
  url: string;
  lang: string;
  label: string;
  provider: string;
  release?: string;
  fps?: number | null;
  hi?: boolean;
  rating?: number;
}

const LANG_LABELS: Record<string, string> = {
  ro: "română", en: "engleză", it: "italiană", es: "spaniolă", fr: "franceză",
  de: "germană", tr: "turcă", ru: "rusă", hu: "maghiară", pt: "portugheză",
  nl: "olandeză", pl: "poloneză", ja: "japoneză", ko: "coreeană", zh: "chineză",
  ar: "arabă", bg: "bulgară", cs: "cehă", el: "greacă", he: "ebraică", hr: "croată",
  da: "daneză", fi: "finlandeză", sv: "suedeză", uk: "ucraineană", vi: "vietnameză",
};

/** ISO 639-2 (codurile addon-ului Stremio) → ISO 639-1 (lang-urile playerului). */
const ISO_639_2_TO_1: Record<string, string> = {
  eng: "en", ron: "ro", rum: "ro", tur: "tr", por: "pt", est: "et", ara: "ar",
  rus: "ru", alb: "sq", sqi: "sq", ukr: "uk", ell: "el", gre: "el", spa: "es",
  ita: "it", ind: "id", per: "fa", fas: "fa", hrv: "hr", vie: "vi", cze: "cs",
  ces: "cs", bul: "bg", mon: "mn", spl: "es", srp: "sr", mac: "mk", mkd: "mk",
  zht: "zh", zho: "zh", jpn: "ja", fre: "fr", fra: "fr", slo: "sk", slk: "sk",
  may: "ms", msa: "ms", ben: "bn", kor: "ko", ger: "de", deu: "de", lav: "lv",
  hun: "hu", pol: "pl", nld: "nl", dan: "da", fin: "fi", swe: "sv", heb: "he",
};

export function normalizeLang(lang: string): string {
  const base = (lang || "").split("-")[0].toLowerCase();
  return ISO_639_2_TO_1[base] || base;
}

function langLabel(lang: string): string {
  const base = normalizeLang(lang);
  return LANG_LABELS[base] || base;
}

function providerLabel(lang: string, release: string | undefined, provider: string, hi?: boolean): string {
  const parts = [langLabel(lang)];
  if (release) parts.push(release.slice(0, 90));
  if (hi) parts.push("HI");
  parts.push(`· ${provider}`);
  return parts.join(" ");
}

/* ------------------- Furnizor 1: OpenSubtitles v3 (Stremio) ------------------- */

interface StremioSub {
  id: string;
  url: string;
  lang: string;
  m?: string;
  g?: string;
  subtitleFileName?: string;
  movieReleaseName?: string;
  fpsMilli?: number;
  season?: number;
  episode?: number;
  hi?: boolean;
}

async function stremioProvider(
  kind: "movie" | "tv",
  imdbId: string,
  season?: number,
  episode?: number
): Promise<CaptionOption[]> {
  // Ambele gazde ale catalogului OpenSubtitles (v3 + subs5) se consultă în
  // paralel și se amestecă — sunt surse distincte cu seturi de versiuni care
  // se suprapun parțial; deduplicarea păstrează toate versiunile unice (RO inclus).
  const hosts = ["https://opensubtitles-v3.strem.io", "https://subs5.strem.io"];
  const feature = kind === "tv" ? `tt${imdbId.replace(/^tt/, "")}:${season}:${episode}` : `tt${imdbId.replace(/^tt/, "")}`;
  const perHost = await Promise.allSettled(
    hosts.map(async (host, i) => {
      const res = await fetch(`${host}/subtitles/${kind}/${feature}.json`, {
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { subtitles?: StremioSub[] };
      const provider = i === 0 ? "OpenSubtitles v3" : "OpenSubtitles subs5";
      return (data.subtitles || []).map((s) => {
        const release = s.movieReleaseName || s.subtitleFileName?.replace(/\.[a-z]{2,4}$/i, "");
        return {
          url: signProxyUrl(assertAllowedUpstream(s.url), "sub"),
          lang: normalizeLang(s.lang),
          label: providerLabel(s.lang, release, provider, s.hi),
          provider,
          release,
          fps: s.fpsMilli ? Math.round((s.fpsMilli / 1000) * 1000) / 1000 : null,
          hi: !!s.hi,
        } satisfies CaptionOption;
      });
    })
  );
  const merged: CaptionOption[] = [];
  for (const r of perHost) if (r.status === "fulfilled") merged.push(...r.value);
  return dedupeCaptions(merged);
}

/* ------------------- Furnizor 2: OpenSubtitles REST (cheie) ------------------- */

async function openSubtitlesRest(
  kind: "movie" | "tv",
  imdbId: string,
  season?: number,
  episode?: number
): Promise<CaptionOption[]> {
  const key = process.env.OPENSUBTITLES_API_KEY;
  if (!key) return [];
  try {
    const params = new URLSearchParams({ imdb_id: imdbId.replace(/^tt/, "") });
    if (kind === "tv") {
      params.set("season_number", String(season));
      params.set("episode_number", String(episode));
    }
    const res = await fetch(`https://api.opensubtitles.com/api/v1/subtitles?${params}`, {
      headers: { "Api-Key": key, Accept: "application/json", "User-Agent": "CADRUStream v2" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      data?: { attributes?: { language?: string; release?: string; hi?: boolean; fps?: number; files?: { file_id: number }[] } }[];
    };
    const options: CaptionOption[] = [];
    for (const item of data.data || []) {
      const attrs = item.attributes;
      const file = attrs?.files?.[0];
      if (!file || !attrs?.language) continue;
      options.push({
        url: signProxyUrl(`https://api.opensubtitles.com/api/v1/download?file_id=${file.file_id}`, "sub"),
        lang: attrs.language.slice(0, 5).toLowerCase(),
        label: providerLabel(attrs.language, attrs.release, "OpenSubtitles.com", attrs.hi),
        provider: "OpenSubtitles.com",
        release: attrs.release,
        fps: attrs.fps ?? null,
        hi: !!attrs.hi,
      });
    }
    return options;
  } catch {
    return [];
  }
}

/* ------------------------- Furnizor 3: SubDL (cheie) ------------------------- */

async function subdlProvider(
  kind: "movie" | "tv",
  imdbId: string,
  season?: number,
  episode?: number
): Promise<CaptionOption[]> {
  const key = process.env.SUBDL_API_KEY;
  if (!key) return [];
  try {
    const params = new URLSearchParams({ api_key: key, imdb_id: imdbId.replace(/^tt/, "") });
    if (kind === "tv") {
      params.set("season_number", String(season));
      params.set("episode_number", String(episode));
    }
    const res = await fetch(`https://api.subdl.com/api/v1/subtitles?${params}`, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      subtitles?: { language?: string; release_name?: string; url?: string; hi?: boolean }[];
    };
    return (data.subtitles || [])
      .filter((s) => s.url)
      .map((s) => ({
        url: signProxyUrl(assertAllowedUpstream(s.url as string), "sub"),
        lang: (s.language || "en").slice(0, 5).toLowerCase(),
        label: providerLabel(s.language || "en", s.release_name, "SubDL", s.hi),
        provider: "SubDL",
        release: s.release_name,
        hi: !!s.hi,
      }));
  } catch {
    return [];
  }
}

/* ------------------------ Furnizor 4: Subs.ro (cheie) ------------------------ */

async function subsRoProvider(kind: "movie" | "tv", imdbId: string): Promise<CaptionOption[]> {
  const key = process.env.SUBS_RO_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch(`https://api.subs.ro/api/v1/subtitles/${kind}/${imdbId.replace(/^tt/, "")}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      subtitles?: { url?: string; release?: string; language?: string; fps?: number }[];
    };
    return (data.subtitles || [])
      .filter((s) => s.url)
      .map((s) => ({
        url: signProxyUrl(assertAllowedUpstream(s.url as string), "sub"),
        lang: (s.language || "ro").slice(0, 5).toLowerCase(),
        label: providerLabel(s.language || "ro", s.release, "Subs.ro"),
        provider: "Subs.ro",
        release: s.release,
        fps: s.fps ?? null,
      }));
  } catch {
    return [];
  }
}

/* ------------------------------ Agregare ------------------------------ */

export interface SubtitleSearchInput {
  type: "movie" | "tv";
  tmdbId: string;
  imdbId?: string;
  season?: string;
  episode?: string;
}

async function imdbFromTmdb(type: "movie" | "tv", tmdbId: string): Promise<string | null> {
  try {
    const data = await tmdbFetch<{ imdb_id?: string | null }>(`/${type}/${tmdbId}/external_ids`, { ttl: 3600 });
    return data.imdb_id || null;
  } catch {
    return null;
  }
}

export interface SubtitleSearchResult {
  captions: CaptionOption[];
  romanianAvailable: boolean;
  providers: string[];
  providersMissingKeys: string[];
}

export async function searchSubtitles(input: SubtitleSearchInput): Promise<SubtitleSearchResult> {
  const { type, tmdbId } = input;
  const season = input.season ? Number(input.season) : undefined;
  const episode = input.episode ? Number(input.episode) : undefined;
  const imdbId = input.imdbId || (await imdbFromTmdb(type, tmdbId));
  if (!imdbId) {
    return { captions: [], romanianAvailable: false, providers: [], providersMissingKeys: missingKeyProviders() };
  }

  const results = await Promise.allSettled([
    stremioProvider(type, imdbId, season, episode),
    openSubtitlesRest(type, imdbId, season, episode),
    subdlProvider(type, imdbId, season, episode),
    subsRoProvider(type, imdbId),
  ]);

  // Eliminare duplicate: aceeași limba + release (fuzzy) = o singură intrare.
  const seen = new Map<string, CaptionOption>();
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    for (const c of r.value) {
      const releaseKey = (c.release || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
      const key = `${c.lang}:${releaseKey}`;
      const prev = seen.get(key);
      if (!prev) seen.set(key, c);
    }
  }
  const captions = [...seen.values()];
  // Prioritate: română recomandată → alte românești → engleză → restul.
  const score = (c: CaptionOption) => {
    if (c.lang === "ro") return c.hi ? 3 : 4;
    if (c.lang === "en") return 2;
    return 1;
  };
  captions.sort((a, b) => score(b) - score(a) || (b.release || "").length - (a.release || "").length);
  return {
    captions,
    romanianAvailable: captions.some((c) => c.lang === "ro"),
    providers: [...new Set(captions.map((c) => c.provider))],
    providersMissingKeys: missingKeyProviders(),
  };
}

export function missingKeyProviders(): string[] {
  const out: string[] = [];
  if (!process.env.OPENSUBTITLES_API_KEY) out.push("OpenSubtitles.com (necesită OPENSUBTITLES_API_KEY)");
  if (!process.env.SUBDL_API_KEY) out.push("SubDL (necesită SUBDL_API_KEY)");
  if (!process.env.SUBS_RO_API_KEY) out.push("Subs.ro (necesită SUBS_RO_API_KEY)");
  return out;
}
