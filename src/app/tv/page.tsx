/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { aniTrending, type AniListMedia } from "@/lib/catalog";
import { tmdbList, type MediaItem } from "@/lib/tmdb";
import { ContinueWatching } from "@/components/continue-watching";
import { vzShows, vzShowPoster, type VzShow } from "@/lib/veziaici";
import { TvImmersion, TvPlatformBadge } from "@/components/tv/tv-os";

export const dynamic = "force-dynamic";

/**
 * CADRU TV — interfața dedicată televizoarelor (LG webOS, Samsung Tizen,
 * Android TV/Google TV, Fire TV), în spiritul aplicației Apple TV, variantă
 * CADRU: bară de tab-uri sus, hero cinematic, rafturi cu postere mari,
 * navigare 100% D-pad telecomandă (data-tv-focus + motorul din src/lib/tv.ts).
 */

const TABS = [
  { id: "acasa", label: "Acasă" },
  { id: "filme", label: "Filme" },
  { id: "seriale", label: "Seriale" },
  { id: "ro", label: "Emisiuni RO" },
  { id: "anime", label: "Anime" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function posterUrl(item: MediaItem): string {
  if (item.poster_path) return `https://image.tmdb.org/t/p/w500${item.poster_path}`;
  if (item.backdrop_path) return `https://image.tmdb.org/t/p/w780${item.backdrop_path}`;
  return "";
}

function wideUrl(item: MediaItem): string {
  if (item.backdrop_path) return `https://image.tmdb.org/t/p/w780${item.backdrop_path}`;
  if (item.poster_path) return `https://image.tmdb.org/t/p/w500${item.poster_path}`;
  return "";
}

async function fetchLogo(kind: string, id: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/${kind}/${id}/images?api_key=${process.env.TMDB_API_KEY}&include_image_language=ro,en,null`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { logos?: { file_path: string; iso_639_1: string | null }[] };
    const logo = data.logos?.find((l) => l.iso_639_1 === "ro") || data.logos?.find((l) => l.iso_639_1 === "en") || data.logos?.[0];
    return logo ? `https://image.tmdb.org/t/p/w500${logo.file_path}` : null;
  } catch {
    return null;
  }
}

interface TvData {
  hero: MediaItem | null;
  heroLogo: string | null;
  heroBackdrop: string;
  heroMeta: string;
  ranked: { items: MediaItem[]; title: string };
  wide1: { items: MediaItem[]; title: string } | null;
  wide2: { items: MediaItem[]; title: string } | null;
  wide3: { items: MediaItem[]; title: string } | null;
  anime: AniListMedia[];
  showContinue: boolean;
  roShows: Array<VzShow & { poster: string | null }>;
}

async function loadTab(tab: TabId): Promise<TvData> {
  if (tab === "ro") {
    const all = await vzShows().catch(() => []);
    const top = all.slice().sort((a, b) => b.count - a.count).slice(0, 14);
    const posters = await Promise.allSettled(top.map((sh) => vzShowPoster(sh.id)));
    return {
      hero: null,
      heroLogo: null,
      heroBackdrop: "",
      heroMeta: "",
      ranked: { items: [], title: "" },
      wide1: null,
      wide2: null,
      wide3: null,
      anime: [],
      showContinue: false,
      roShows: top.map((sh, i) => ({ ...sh, poster: posters[i].status === "fulfilled" ? posters[i].value : null })),
    };
  }
  if (tab === "filme") {
    const [trending, nowPlaying, topRated, romanian] = await Promise.allSettled([
      tmdbList("/trending/movie/week", {}, 600),
      tmdbList("/movie/now_playing", { region: "RO" }, 600),
      tmdbList("/movie/top_rated", {}, 3600),
      tmdbList("/discover/movie", { with_origin_language: "ro", sort_by: "popularity.desc" }, 900),
    ]);
    const v = <T,>(r: PromiseSettledResult<T>, fb: T): T => (r.status === "fulfilled" ? r.value : fb);
    const topRatedList = v(topRated, []);
    const hero = topRatedList[0] || v(trending, [])[0] || null;
    return {
      hero,
      heroLogo: hero ? await fetchLogo(hero.kind, hero.id) : null,
      heroBackdrop: hero ? wideUrl(hero) : "",
      heroMeta: hero ? `${hero.release_date?.slice(0, 4) || "—"} · Film${hero.vote_average ? ` · ${hero.vote_average.toFixed(1)} ★ TMDB` : ""}` : "",
      ranked: { items: topRatedList.slice(0, 10), title: "Top 10 cele mai apreciate filme" },
      wide1: { items: v(trending, []).slice(0, 14), title: "În tendințe — filme" },
      wide2: { items: v(nowPlaying, []).slice(0, 14), title: "Lansări recente în cinematografe" },
      wide3: { items: v(romanian, []).slice(0, 14), title: "Cine românesc în evidență" },
      anime: [],
      showContinue: true,
      roShows: [],
    };
  }
  if (tab === "seriale") {
    const [trendingTv, popularTv, topRatedTv] = await Promise.allSettled([
      tmdbList("/trending/tv/week", {}, 600),
      tmdbList("/tv/popular", {}, 600),
      tmdbList("/tv/top_rated", {}, 3600),
    ]);
    const v = <T,>(r: PromiseSettledResult<T>, fb: T): T => (r.status === "fulfilled" ? r.value : fb);
    const trendingList = v(trendingTv, []);
    const hero = trendingList[0] || v(popularTv, [])[0] || null;
    return {
      hero,
      heroLogo: hero ? await fetchLogo(hero.kind, hero.id) : null,
      heroBackdrop: hero ? wideUrl(hero) : "",
      heroMeta: hero ? `${hero.release_date?.slice(0, 4) || "—"} · Serial${hero.vote_average ? ` · ${hero.vote_average.toFixed(1)} ★ TMDB` : ""}` : "",
      ranked: { items: trendingList.slice(0, 10), title: "Top 10 seriale ale săptămânii" },
      wide1: { items: v(popularTv, []).slice(0, 14), title: "Seriale populare" },
      wide2: { items: v(topRatedTv, []).slice(0, 14), title: "Cele mai apreciate seriale" },
      wide3: null,
      anime: [],
      showContinue: true,
      roShows: [],
    };
  }
  if (tab === "anime") {
    const anime = await aniTrending(18).catch(() => [] as AniListMedia[]);
    return {
      hero: null,
      heroLogo: null,
      heroBackdrop: anime[0]?.bannerImage || anime[0]?.coverImage.large || "",
      heroMeta: anime[0] ? `${anime[0].seasonYear || ""} · Anime · AniList` : "",
      ranked: { items: [], title: "" },
      wide1: null,
      wide2: null,
      wide3: null,
      anime,
      showContinue: false,
      roShows: [],
    };
  }
  const [trending, top10, popularTv, romanian, anime] = await Promise.allSettled([
    tmdbList("/trending/movie/week", {}, 600),
    tmdbList("/trending/all/week", {}, 600),
    tmdbList("/tv/popular", {}, 600),
    tmdbList("/discover/movie", { with_origin_language: "ro", sort_by: "popularity.desc" }, 900),
    aniTrending(14),
  ]);
  const v = <T,>(r: PromiseSettledResult<T>, fb: T): T => (r.status === "fulfilled" ? r.value : fb);
  const trendingList = v(trending, []);
  const hero = trendingList[0] || v(popularTv, [])[0] || null;
  return {
    hero,
    heroLogo: hero ? await fetchLogo(hero.kind, hero.id) : null,
    heroBackdrop: hero ? wideUrl(hero) : "",
    heroMeta: hero ? `${hero.release_date?.slice(0, 4) || "—"} · ${hero.kind === "tv" ? "Serial" : "Film"}${hero.vote_average ? ` · ${hero.vote_average.toFixed(1)} ★ TMDB` : ""}` : "",
    ranked: { items: v(top10, []).slice(0, 10), title: "Top 10 astăzi" },
    roShows: [],
    wide1: { items: trendingList.slice(1, 15), title: "În tendințe acum" },
    wide2: { items: v(popularTv, []).slice(0, 14), title: "Seriale populare" },
    wide3: { items: v(romanian, []).slice(0, 14), title: "Cine românesc în evidență" },
    anime: v(anime, []),
    showContinue: true,
  };
}

function TvCard({ item, wide = false }: { item: MediaItem; wide?: boolean }) {
  const src = wide ? wideUrl(item) : posterUrl(item);
  return (
    <Link prefetch={false} href={`/watch/${item.kind}/${item.id}`} className={`tvos-card ${wide ? "wide" : ""}`} data-tv-focus aria-label={`${item.title} — deschide`}>
      <span className="tvos-poster">{src ? <img src={src} alt="" loading="lazy" /> : <span className="tvos-poster empty" />}</span>
      <span className="tvos-card-title">{item.title}</span>
      <span className="tvos-card-meta">{item.release_date?.slice(0, 4) || "—"} · {item.kind === "tv" ? "Serial" : "Film"}</span>
    </Link>
  );
}

function RankedCard({ item, rank }: { item: MediaItem; rank: number }) {
  const src = posterUrl(item);
  return (
    <Link prefetch={false} href={`/watch/${item.kind}/${item.id}`} className="tvos-card ranked" data-tv-focus aria-label={`${item.title} — deschide`}>
      <span className="tvos-rank" aria-hidden>{rank}</span>
      <span className="tvos-poster">{src ? <img src={src} alt="" loading="lazy" /> : <span className="tvos-poster empty" />}</span>
      <span className="tvos-card-title">{item.title}</span>
      <span className="tvos-card-meta">{item.release_date?.slice(0, 4) || "—"} · {item.kind === "tv" ? "Serial" : "Film"}</span>
    </Link>
  );
}

function Shelf({ title, children, wide = false }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <section className="tvos-shelf">
      <h2 className="tvos-shelf-title">{title}</h2>
      <div className={`tvos-row ${wide ? "wide" : ""}`}>{children}</div>
    </section>
  );
}

export default async function TvPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const raw = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : "acasa";
  const data = await loadTab(tab);

  return (
    <div className="tvos">
      <TvImmersion />
      <header className="tvos-top">
        <Link prefetch={false} href="/tv" className="tvos-logo" data-tv-focus aria-label="CADRU Mod TV — Acasă">
          CADRU<span>TV</span>
        </Link>
        <nav className="tvos-tabs" aria-label="Secțiuni Mod TV">
          {TABS.map((t) => (
            <Link prefetch={false} key={t.id} href={t.id === "acasa" ? "/tv" : `/tv?tab=${t.id}`} className={`tvos-tab ${t.id === tab ? "active" : ""}`} data-tv-focus>
              {t.label}
            </Link>
          ))}
          <Link prefetch={false} href="/search" className="tvos-tab" data-tv-focus>Căutare</Link>
          <Link prefetch={false} href="/settings" className="tvos-tab" data-tv-focus>Setări</Link>
        </nav>
      </header>

      {data.hero && data.heroBackdrop && (
        <section className="tvos-hero" aria-label="Recomandarea zilei">
          <img src={data.heroBackdrop} alt="" className="tvos-hero-bg" />
          <div className="tvos-hero-shade" aria-hidden />
          <div className="tvos-hero-content">
            {data.heroLogo ? (
              <img src={data.heroLogo} alt={data.hero.title} className="tvos-hero-logo" />
            ) : (
              <h1 className="tvos-hero-title">{data.hero.title}</h1>
            )}
            <p className="tvos-hero-meta">{data.heroMeta}</p>
            <div className="tvos-hero-actions">
              <Link prefetch={false} href={`/watch/${data.hero.kind}/${data.hero.id}`} className="tvos-btn primary" data-tv-focus>
                <span aria-hidden>▶</span> Redare
              </Link>
              <Link prefetch={false} href={`/watch/${data.hero.kind}/${data.hero.id}`} className="tvos-btn glass" data-tv-focus>
                Mai multe detalii
              </Link>
            </div>
          </div>
        </section>
      )}

      {tab === "ro" ? (
        data.roShows.length > 0 ? (
          <Shelf title="Emisiuni și seriale românești — VeziAici.NET">
            {data.roShows.map((sh) => (
              <Link key={sh.id} href={`/ro-tv/${sh.id}`} className="tvos-card anime" data-tv-focus aria-label={sh.name}>
                <span className="tvos-poster">
                  {sh.poster ? <img src={sh.poster} alt="" loading="lazy" /> : <span className="tvos-ro-letter">{sh.name.slice(0, 1).toUpperCase()}</span>}
                </span>
                <span className="tvos-card-title">{sh.name}</span>
                <span className="tvos-card-meta">{sh.count} episoade</span>
              </Link>
            ))}
          </Shelf>
        ) : (
          <p className="tvos-empty">Emisiunile românești nu sunt disponibile momentan.</p>
        )
      ) : tab === "anime" ? (
        data.anime.length > 0 ? (
          <Shelf title="Anime în tendințe — AniList" >
            {data.anime.map((a) => (
              <Link
                key={a.id}
                href={`/search?q=${encodeURIComponent(a.title.romaji || a.title.english || "")}`}
                className="tvos-card anime"
                data-tv-focus
                aria-label={a.title.romaji || a.title.english || "Anime"}
              >
                <span className="tvos-poster"><img src={a.coverImage.large} alt="" loading="lazy" /></span>
                <span className="tvos-card-title">{a.title.romaji || a.title.english}</span>
                <span className="tvos-card-meta">{a.seasonYear || ""}{a.averageScore ? ` · ${(a.averageScore / 10).toFixed(1)} ★` : ""}</span>
              </Link>
            ))}
          </Shelf>
        ) : (
          <p className="tvos-empty">Catalogul anime nu este disponibil momentan.</p>
        )
      ) : (
        <>
          {data.showContinue && <ContinueWatching />}
          {data.ranked.items.length > 0 && (
            <Shelf title={data.ranked.title}>
              {data.ranked.items.map((item, i) => (
                <RankedCard key={`${item.kind}-${item.id}`} item={item} rank={i + 1} />
              ))}
            </Shelf>
          )}
          {data.wide1 && data.wide1.items.length > 0 && (
            <Shelf title={data.wide1.title} wide>
              {data.wide1.items.map((item) => (
                <TvCard key={`${item.kind}-${item.id}`} item={item} wide />
              ))}
            </Shelf>
          )}
          {data.wide2 && data.wide2.items.length > 0 && (
            <Shelf title={data.wide2.title} wide>
              {data.wide2.items.map((item) => (
                <TvCard key={`${item.kind}-${item.id}`} item={item} wide />
              ))}
            </Shelf>
          )}
          {data.wide3 && data.wide3.items.length > 0 && (
            <Shelf title={data.wide3.title} wide>
              {data.wide3.items.map((item) => (
                <TvCard key={`${item.kind}-${item.id}`} item={item} wide />
              ))}
            </Shelf>
          )}
        </>
      )}

      <footer className="tvos-footer">
        <TvPlatformBadge />
        <span className="tvos-note">Subtitrări RO · Sync to Audio · surse native</span>
        <Link prefetch={false} href="/" className="tvos-link" data-tv-focus>Versiunea completă</Link>
      </footer>
    </div>
  );
}
