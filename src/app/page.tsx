import { Suspense } from "react";
import Link from "next/link";
import { aniTrending } from "@/lib/catalog";
import { tmdbList, genreNameRo } from "@/lib/tmdb";
import { Hero, type HeroItem } from "@/components/hero";
import { CardsRow, Top10Row, Row } from "@/components/cards";
import { ContinueWatching } from "@/components/continue-watching";
import { PersonalizedRow } from "@/components/personalized";
import { TvLanding } from "@/components/tv/tv-os";
import { vzShows, vzShowPoster } from "@/lib/veziaici";

export const dynamic = "force-dynamic";

/**
 * HOME cu STREAMING Suspense (App Router):
 * — shell-ul (nav + zonele fără date) se afișează INSTANT
 * — fiecare rând se încarcă la server independent și curge în pagină
 *   când datele lui sunt gata (fără să blocheze restul)
 * — skeleton-urile reservă exact spațiul final (fără layout shift)
 */

/* ────────────── fallback-uri (skeleton-uri Netflin) ────────────── */

function RowSkeleton({ title, wide = false }: { title: string; wide?: boolean }) {
  return (
    <section className="row nf-skel-row" aria-label={`${title} — se încarcă`}>
      <div className="row-head">
        <h2 className="row-title">{title}</h2>
      </div>
      <div className={`nf-skel-cards ${wide ? "wide" : ""}`} aria-hidden>
        {Array.from({ length: 7 }).map((_, i) => (
          <span key={i} className={`nf-skel-card ${wide ? "wide" : ""}`} />
        ))}
      </div>
    </section>
  );
}

function HeroSkeleton() {
  return (
    <section className="hero nf-skel-hero" aria-label="Recomandarea zilei — se încarcă">
      <div className="nf-skel-hero-body" aria-hidden>
        <span className="nf-skel-line w40" />
        <span className="nf-skel-line w70" />
        <span className="nf-skel-line w25" />
      </div>
    </section>
  );
}

/* ────────────── secțiuni streamed (server components) ────────────── */

async function HeroSection() {
  const trending = await tmdbList("/trending/movie/week", {}, 600);
  const heroItems: HeroItem[] = trending.slice(0, 5).map((item) => ({ ...item, logo: null }));
  // Logo-urile se obțin la server pentru primele 5 titluri (în paralel)
  await Promise.allSettled(
    heroItems.map(async (item, i) => {
      try {
        const res = await fetch(
          `https://api.themoviedb.org/3/${item.kind}/${item.id}/images?api_key=${process.env.TMDB_API_KEY}&include_image_language=ro,en,null`,
          { next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { logos?: { file_path: string; iso_639_1: string | null }[] };
        const logo = data.logos?.find((l) => l.iso_639_1 === "ro") || data.logos?.find((l) => l.iso_639_1 === "en") || data.logos?.[0];
        if (logo) heroItems[i].logo = `https://image.tmdb.org/t/p/w500${logo.file_path}`;
      } catch {
        // fără logo — se folosește titlul text
      }
    })
  );
  return <Hero items={heroItems} />;
}

async function Top10Section() {
  const top10 = await tmdbList("/trending/all/week", {}, 600);
  return <Top10Row items={top10} title="Top 10 astăzi" />;
}

async function TrendingMoviesSection() {
  const trending = await tmdbList("/trending/movie/week", {}, 600);
  return <CardsRow items={trending.slice(5)} title="Filme în tendințe" href="/explore?type=movie&sort=trending" wide />;
}

async function TrendingTvSection() {
  const trendingTv = await tmdbList("/trending/tv/week", {}, 600);
  return <CardsRow items={trendingTv} title="Seriale în tendințe" href="/explore?type=tv" wide />;
}

async function NetflixMoviesSection() {
  const netflixMovies = await tmdbList("/discover/movie", { with_watch_providers: "8", watch_region: "US", sort_by: "popularity.desc" }, 900);
  if (netflixMovies.length === 0) return null;
  return <CardsRow items={netflixMovies} title="Filme pe Netflix" href="/explore?type=movie" wide />;
}

async function NetflixTvSection() {
  const netflixTv = await tmdbList("/discover/tv", { with_watch_providers: "8", watch_region: "US", sort_by: "popularity.desc" }, 900);
  if (netflixTv.length === 0) return null;
  return <CardsRow items={netflixTv} title="Seriale pe Netflix" href="/explore?type=tv" wide />;
}

async function NowPlayingSection() {
  const nowPlaying = await tmdbList("/movie/now_playing", { region: "RO" }, 600);
  if (nowPlaying.length === 0) return null;
  return <CardsRow items={nowPlaying} title="Lansări recente în cinematografe" href="/explore?type=movie" wide />;
}

async function TopRatedMoviesSection() {
  const topRated = await tmdbList("/movie/top_rated", {}, 3600);
  return <CardsRow items={topRated} title="Cele mai apreciate filme" href="/explore?type=movie&sort=rating" wide />;
}

async function TopRatedTvSection() {
  const topRatedTv = await tmdbList("/tv/top_rated", {}, 3600);
  return <CardsRow items={topRatedTv} title="Cele mai apreciate seriale" href="/explore?type=tv&sort=rating" wide />;
}

async function RomanianSection() {
  const romanian = await tmdbList("/discover/movie", { with_origin_language: "ro", sort_by: "popularity.desc" }, 900);
  if (romanian.length === 0) return null;
  return <CardsRow items={romanian} title="Cine românesc în evidență" href="/explore?type=movie&origin=ro" wide />;
}

async function AnimeSection() {
  const anime = await aniTrending(16);
  if (anime.length === 0) return null;
  return (
    <Row title="Catalog anime" subtitle="AniList · tendințe" href="/explore?type=anime">
      {anime.map((a) => (
        <Link
          key={a.id}
          href={`/search?q=${encodeURIComponent(a.title.romaji || a.title.english || "")}`}
          className="anime-card"
          data-tv-focus
          aria-label={a.title.romaji || a.title.english || "Anime"}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.coverImage.large} alt="" loading="lazy" className="anime-poster" />
          <span className="card-title">{a.title.romaji || a.title.english}</span>
          <span className="card-meta">
            {a.seasonYear || ""}
            {a.averageScore ? ` · ${(a.averageScore / 10).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} ★` : ""}
          </span>
        </Link>
      ))}
    </Row>
  );
}

async function VeziAiciSection() {
  const vzAll = await vzShows().catch(() => []);
  const vzTop = vzAll.slice().sort((a, b) => b.count - a.count).slice(0, 12);
  const vzPosters = await Promise.allSettled(vzTop.map((s) => vzShowPoster(s.id)));
  const vzTiles = vzTop.map((s, i) => ({ ...s, poster: vzPosters[i].status === "fulfilled" ? vzPosters[i].value : null }));
  if (vzTiles.length === 0) return null;
  return (
    <section className="row" aria-label="Emisiuni românești VeziAici">
      <div className="row-head">
        <h2 className="row-title">Emisiuni românești</h2>
        <Link href="/ro-tv" className="row-more" data-tv-focus>Toate</Link>
      </div>
      <div className="ro-tv-strip">
        {vzTiles.map((s) => (
          <Link key={s.id} href={`/ro-tv/${s.id}`} className="ro-tv-card" data-tv-focus>
            <span className="ro-tv-poster">
              {s.poster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.poster} alt="" loading="lazy" />
              ) : (
                <span className="ro-tv-letter">{s.name.slice(0, 1).toUpperCase()}</span>
              )}
              <span className="ro-tv-count">{s.count} ep.</span>
            </span>
            <span className="ro-tv-name">{s.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ────────────── date statice (randate instant, fără fetch) ────────────── */

const COLLECTIONS: { name: string; params: Record<string, string>; kind: "movie" | "tv" }[] = [
  { name: "Universul Marvel", params: { with_companies: "420", sort_by: "popularity.desc" }, kind: "movie" },
  { name: "DC Universe", params: { with_companies: "9993", sort_by: "popularity.desc" }, kind: "movie" },
  { name: "Anime esențial", params: { with_genres: "16", with_origin_language: "ja", sort_by: "popularity.desc" }, kind: "movie" },
  { name: "Cine românesc", params: { with_origin_language: "ro", sort_by: "vote_average.desc", "vote_count.gte": "40" }, kind: "movie" },
  { name: "Sci-Fi premium", params: { with_genres: "878", sort_by: "vote_average.desc", "vote_count.gte": "1500" }, kind: "movie" },
  { name: "Horror pentru tinea de respirație", params: { with_genres: "27", sort_by: "popularity.desc" }, kind: "movie" },
];

const PROVIDER_TILES: { n: string; s: string }[] = [
  { n: "Wing", s: "nativ · subtitrări" },
  { n: "VidSpark", s: "nativ · sync audio" },
  { n: "VidSrc", s: "embed" },
  { n: "AutoEmbed", s: "embed" },
  { n: "VidY", s: "embed" },
  { n: "MoviesAPI", s: "embed" },
  { n: "EmbedWave", s: "embed" },
  { n: "VidCore", s: "embed" },
  { n: "VidRift", s: "embed" },
  { n: "Viduki", s: "embed" },
];

/* ────────────── pagina ────────────── */

export default function HomePage() {
  return (
    <div className="page-home">
      <TvLanding />
      <Suspense fallback={<HeroSkeleton />}>
        <HeroSection />
      </Suspense>

      <div className="page-home-rows">
        <ContinueWatching />
        <Suspense fallback={<RowSkeleton title="Top 10 astăzi" />}>
          <Top10Section />
        </Suspense>
        <Suspense fallback={<RowSkeleton title="Filme în tendințe" wide />}>
          <TrendingMoviesSection />
        </Suspense>
        <Suspense fallback={<RowSkeleton title="Seriale în tendințe" wide />}>
          <TrendingTvSection />
        </Suspense>
        <Suspense fallback={<RowSkeleton title="Filme pe Netflix" wide />}>
          <NetflixMoviesSection />
        </Suspense>
        <Suspense fallback={<RowSkeleton title="Seriale pe Netflix" wide />}>
          <NetflixTvSection />
        </Suspense>
        <Suspense fallback={<RowSkeleton title="Lansări recente în cinematografe" wide />}>
          <NowPlayingSection />
        </Suspense>

        <section className="row provider-strip" aria-label="Surse de redare disponibile">
          <div className="row-head">
            <h2 className="row-title">Surse disponibile</h2>
          </div>
          <div className="provider-tiles">
            {PROVIDER_TILES.map((p) => (
              <span key={p.n} className="provider-tile" data-tv-focus>
                <span className="provider-tile-logo">{p.n}</span>
                <span className="provider-tile-sub">{p.s}</span>
              </span>
            ))}
          </div>
        </section>

        <PersonalizedRow />
        <Suspense fallback={<RowSkeleton title="Cele mai apreciate filme" wide />}>
          <TopRatedMoviesSection />
        </Suspense>
        <Suspense fallback={<RowSkeleton title="Cele mai apreciate seriale" wide />}>
          <TopRatedTvSection />
        </Suspense>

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

        <Suspense fallback={<RowSkeleton title="Catalog anime" />}>
          <AnimeSection />
        </Suspense>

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

        <Suspense fallback={<RowSkeleton title="Cine românesc în evidență" wide />}>
          <RomanianSection />
        </Suspense>
        <Suspense fallback={<RowSkeleton title="Emisiuni românești" />}>
          <VeziAiciSection />
        </Suspense>
      </div>
    </div>
  );
}
