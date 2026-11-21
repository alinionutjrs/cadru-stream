import Link from "next/link";
import { aniTrending, type AniListMedia } from "@/lib/catalog";
import { tmdbList, genreNameRo } from "@/lib/tmdb";
import { Hero, type HeroItem } from "@/components/hero";
import { CardsRow, Top10Row, Row } from "@/components/cards";
import { ContinueWatching } from "@/components/continue-watching";
import { PersonalizedRow } from "@/components/personalized";
import { TvLanding } from "@/components/tv/tv-os";

export const dynamic = "force-dynamic";

interface HomeData {
  trending: Awaited<ReturnType<typeof tmdbList>>;
  top10: Awaited<ReturnType<typeof tmdbList>>;
  trendingTv: Awaited<ReturnType<typeof tmdbList>>;
  popularTv: Awaited<ReturnType<typeof tmdbList>>;
  nowPlaying: Awaited<ReturnType<typeof tmdbList>>;
  topRated: Awaited<ReturnType<typeof tmdbList>>;
  romanian: Awaited<ReturnType<typeof tmdbList>>;
  anime: AniListMedia[];
}

async function loadHome(): Promise<HomeData> {
  const [
    trending, top10, trendingTv, popularTv, nowPlaying, topRated, romanian, anime,
  ] = await Promise.allSettled([
    tmdbList("/trending/movie/week", {}, 600),
    tmdbList("/trending/all/week", {}, 600),
    tmdbList("/trending/tv/week", {}, 600),
    tmdbList("/tv/popular", {}, 600),
    tmdbList("/movie/now_playing", { region: "RO" }, 600),
    tmdbList("/movie/top_rated", {}, 3600),
    tmdbList("/discover/movie", { with_origin_language: "ro", sort_by: "popularity.desc" }, 900),
    aniTrending(16),
  ]);
  const val = <T,>(r: PromiseSettledResult<T>, fallback: T): T => (r.status === "fulfilled" ? r.value : fallback);
  return {
    trending: val(trending, []),
    top10: val(top10, []),
    trendingTv: val(trendingTv, []),
    popularTv: val(popularTv, []),
    nowPlaying: val(nowPlaying, []),
    topRated: val(topRated, []),
    romanian: val(romanian, []),
    anime: val(anime, []),
  };
}

const COLLECTIONS: { name: string; params: Record<string, string>; kind: "movie" | "tv" }[] = [
  { name: "Universul Marvel", params: { with_companies: "420", sort_by: "popularity.desc" }, kind: "movie" },
  { name: "DC Universe", params: { with_companies: "9993", sort_by: "popularity.desc" }, kind: "movie" },
  { name: "Anime esențial", params: { with_genres: "16", with_origin_language: "ja", sort_by: "popularity.desc" }, kind: "movie" },
  { name: "Cine românesc", params: { with_origin_language: "ro", sort_by: "vote_average.desc", "vote_count.gte": "40" }, kind: "movie" },
  { name: "Sci-Fi premium", params: { with_genres: "878", sort_by: "vote_average.desc", "vote_count.gte": "1500" }, kind: "movie" },
  { name: "Horror pentru tinea de respirație", params: { with_genres: "27", sort_by: "popularity.desc" }, kind: "movie" },
];

export default async function HomePage() {
  const data = await loadHome();

  const heroItems: HeroItem[] = data.trending.slice(0, 5).map((item, i) => ({
    ...item,
    logo: null,
  }));
  // Logo-urile se obțin la server pentru primele 5 titluri (în paralel)
  await Promise.allSettled(
    data.trending.slice(0, 5).map(async (item, i) => {
      try {
        const res = await fetch(
          `https://api.themoviedb.org/3/${item.kind}/${item.id}/images?api_key=${process.env.TMDB_API_KEY}&include_image_language=ro,en,null`,
          { cache: "no-store", signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) return;
        const data2 = (await res.json()) as { logos?: { file_path: string; iso_639_1: string | null }[] };
        const logo = data2.logos?.find((l) => l.iso_639_1 === "ro") || data2.logos?.find((l) => l.iso_639_1 === "en") || data2.logos?.[0];
        if (logo) heroItems[i].logo = `https://image.tmdb.org/t/p/w500${logo.file_path}`;
      } catch {
        // fără logo — se folosește titlul text
      }
    })
  );

  return (
    <div className="page-home">
      <TvLanding />
      <Hero items={heroItems} />

      <div className="page-home-rows">
        <ContinueWatching />
        <Top10Row items={data.top10} title="Top 10 astăzi" />
        <CardsRow items={data.trending.slice(5)} title="În tendințe acum" href="/explore?type=movie&sort=trending" wide />
        <PersonalizedRow />
        <CardsRow items={data.popularTv} title="Seriale populare" href="/explore?type=tv" wide />
        <CardsRow items={data.nowPlaying} title="Lansări recente în cinematografe" href="/explore?type=movie" wide />

        <section className="row" aria-label="Filme după gen">
          <div className="row-head">
            <h2 className="row-title">Filme după gen</h2>
          </div>
          <div className="genre-chips">
            {[28, 35, 27, 878, 16, 53, 12, 18].map((genre) => (
              <Link key={genre} href={`/explore?type=movie&genre=${genre}`} className="genre-chip" data-tv-focus>
                {genreNameRo(genre)}
              </Link>
            ))}
          </div>
        </section>

        <section className="row" aria-label="Seriale după gen">
          <div className="row-head">
            <h2 className="row-title">Seriale după gen</h2>
          </div>
          <div className="genre-chips">
            {[10759, 10765, 10764, 18, 35, 80, 9648, 10768].map((genre) => (
              <Link key={genre} href={`/explore?type=tv&genre=${genre}`} className="genre-chip" data-tv-focus>
                {genreNameRo(genre)}
              </Link>
            ))}
          </div>
        </section>

        {data.anime.length > 0 && (
          <Row title="Catalog anime" subtitle="AniList · tendințe" href="/explore?type=anime">
            {data.anime.map((anime) => (
              <Link
                key={anime.id}
                href={`/search?q=${encodeURIComponent(anime.title.romaji || anime.title.english || "")}`}
                className="anime-card"
                data-tv-focus
                aria-label={anime.title.romaji || anime.title.english || "Anime"}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={anime.coverImage.large} alt="" loading="lazy" className="anime-poster" />
                <span className="card-title">{anime.title.romaji || anime.title.english}</span>
                <span className="card-meta">{anime.seasonYear || ""}{anime.averageScore ? ` · ${(anime.averageScore / 10).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} ★` : ""}</span>
              </Link>
            ))}
          </Row>
        )}

        <section className="row" aria-label="Colecții">
          <div className="row-head">
            <h2 className="row-title">Colecții</h2>
          </div>
          <div className="collection-grid">
            {COLLECTIONS.map((collection) => {
              const params = new URLSearchParams({ type: collection.kind, ...collection.params });
              return (
                <Link key={collection.name} href={`/explore?${params}`} className="collection-card" data-tv-focus>
                  <span className="collection-name">{collection.name}</span>
                  <span className="collection-kind">{collection.kind === "movie" ? "Filme" : "Seriale"}</span>
                </Link>
              );
            })}
          </div>
        </section>

        <CardsRow items={data.trendingTv} title="Seriale în tendințe" href="/explore?type=tv" wide />
        <CardsRow items={data.topRated} title="Cele mai apreciate filme" href="/explore?type=movie&sort=rating" wide />
        {data.romanian.length > 0 && <CardsRow items={data.romanian} title="Cine românesc în evidență" href="/explore?type=movie&origin=ro" wide />}
      </div>
    </div>
  );
}
