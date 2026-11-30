import Link from "next/link";
import type { Metadata } from "next";
import { tmdbList, genreNameRo } from "@/lib/tmdb";
import { MediaCard } from "@/components/cards";
import type { MediaItem } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explorare filme și seriale",
  description: "Caută și filtrează filme, seriale și anime după gen, rating și popularitate — cu subtitrări românești.",
};

export default async function ExplorePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const type = (query.type === "tv" || query.type === "anime" ? query.type : "movie") as "movie" | "tv" | "anime";
  const genre = query.genre && /^\d{1,5}$/.test(query.genre) ? query.genre : undefined;
  const provider = query.provider && /^\d{1,4}$/.test(query.provider) ? query.provider : undefined;
  const year = query.year && /^\d{4}$/.test(query.year) ? query.year : undefined;
  const origin = query.origin === "ro" ? "ro" : undefined;
  const sort = query.sort === "rating" ? "vote_average.desc" : query.sort === "new" ? "primary_release_date.desc" : "popularity.desc";
  const page = query.page && /^\d{1,3}$/.test(query.page) ? Number(query.page) : 1;

  let items: MediaItem[] = [];
  let anime: { id: number; romaji: string; english: string; poster: string; year: number; score: number }[] = [];
  let providers: { id: number; name: string; logo: string | null }[] = [];

  if (type === "anime") {
    const { aniTrending } = await import("@/lib/catalog");
    const results = await aniTrending(30);
    anime = results.map((a) => ({
      id: a.id,
      romaji: a.title.romaji || a.title.english || "",
      english: a.title.english || a.title.romaji || "",
      poster: a.coverImage.large,
      year: a.seasonYear || 0,
      score: a.averageScore / 10,
    }));
  } else {
    const params: Record<string, string | number | undefined> = {
      sort_by: type === "movie" ? sort.replace("primary_release_date", "primary_release_date") : sort.replace("primary_release_date", "first_air_date"),
      page,
      include_adult: "false",
    };
    if (genre) params.with_genres = genre;
    if (year) params[type === "movie" ? "primary_release_year" : "first_air_date_year"] = year;
    if (origin) params.with_origin_language = "ro";
    if (provider) params.with_watch_providers = provider;
    if (provider) params.watch_region = "RO";
    const discoverPath = type === "movie" ? "/discover/movie" : "/discover/tv";
    items = await tmdbList(discoverPath, params, 300).catch(() => []);

    // Furnizori de streaming disponibili în România (TMDB watch providers, RO)
    try {
      const res = await fetch(`https://api.themoviedb.org/3/watch/providers/${type}?watch_region=RO&api_key=${process.env.TMDB_API_KEY}&language=ro-RO`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const data = (await res.json()) as { results?: { provider_id: number; provider_name: string; logo_path: string }[] };
        providers = (data.results || []).slice(0, 10).map((p) => ({
          id: p.provider_id,
          name: p.provider_name,
          logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null,
        }));
      }
    } catch {
      providers = [];
    }
  }

  const baseParams = (patch: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { type, genre, provider, year, origin, sort: query.sort, ...patch };
    for (const [key, value] of Object.entries(merged)) if (value) params.set(key, value);
    return `/explore?${params}`;
  };

  return (
    <div className="page-explore">
      <h1 className="page-title">{type === "movie" ? "Explorează filme" : type === "tv" ? "Explorează seriale" : "Catalog anime"}</h1>

      <div className="explore-tabs">
        <Link href={baseParams({ type: "movie" })} className={`explore-tab ${type === "movie" ? "active" : ""}`} data-tv-focus>Filme</Link>
        <Link href={baseParams({ type: "tv" })} className={`explore-tab ${type === "tv" ? "active" : ""}`} data-tv-focus>Seriale</Link>
        <Link href={baseParams({ type: "anime" })} className={`explore-tab ${type === "anime" ? "active" : ""}`} data-tv-focus>Anime</Link>
      </div>

      {type !== "anime" && (
        <div className="explore-filters">
          <div className="filter-group">
            <span className="filter-label">Gen</span>
            <Link href={baseParams({ genre: undefined })} className={`filter-chip ${!genre ? "active" : ""}`} data-tv-focus>Toate</Link>
            {(type === "movie" ? [28, 35, 27, 878, 16, 53, 12, 18, 80, 14] : [10759, 10765, 10764, 18, 35, 80, 9648, 16, 10768, 37]).map((g) => (
              <Link key={g} href={baseParams({ genre: String(g) })} className={`filter-chip ${genre === String(g) ? "active" : ""}`} data-tv-focus>
                {genreNameRo(g)}
              </Link>
            ))}
          </div>
          {providers.length > 0 && (
            <div className="filter-group">
              <span className="filter-label">Platformă (RO)</span>
              <Link href={baseParams({ provider: undefined })} className={`filter-chip ${!provider ? "active" : ""}`} data-tv-focus>Toate</Link>
              {providers.map((p) => (
                <Link key={p.id} href={baseParams({ provider: String(p.id) })} className={`filter-chip with-logo ${provider === String(p.id) ? "active" : ""}`} data-tv-focus>
                  {p.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.logo} alt="" loading="lazy" className="provider-logo" />
                  ) : null}
                  {p.name}
                </Link>
              ))}
            </div>
          )}
          <div className="filter-group">
            <span className="filter-label">Sortare</span>
            <Link href={baseParams({ sort: undefined })} className={`filter-chip ${!query.sort ? "active" : ""}`} data-tv-focus>Populare</Link>
            <Link href={baseParams({ sort: "rating" })} className={`filter-chip ${query.sort === "rating" ? "active" : ""}`} data-tv-focus>Rating</Link>
            <Link href={baseParams({ sort: "new" })} className={`filter-chip ${query.sort === "new" ? "active" : ""}`} data-tv-focus>Cele mai noi</Link>
          </div>
        </div>
      )}

      {type === "anime" ? (
        <div className="card-grid">
          {anime.map((a) => (
            <Link key={a.id} href={`/search?q=${encodeURIComponent(a.romaji)}`} className="media-card" data-tv-focus>
              <span className="card-link">
                <span className="card-frame">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.poster} alt="" loading="lazy" className="card-img cover" />
                </span>
                <span className="card-title">{a.romaji}</span>
                <span className="card-meta">{a.year}{a.score > 0 ? ` · ${a.score.toLocaleString("ro-RO", { maximumFractionDigits: 1 })} ★` : ""}</span>
              </span>
            </Link>
          ))}
          {!anime.length && <p className="empty-note">Catalogul anime nu este disponibil momentan.</p>}
        </div>
      ) : (
        <>
          {items.length ? (
            <div className="card-grid">
              {items.map((item, i) => (
                <MediaCard key={`${item.kind}:${item.id}`} item={item} priority={i < 8} />
              ))}
            </div>
          ) : (
            <p className="empty-note">Niciun titlu pentru filtrele curente.</p>
          )}
          {(query.page || items.length > 0) && items.length > 0 && (
            <div className="pagination">
              {page > 1 && <Link href={baseParams({ page: String(page - 1) })} className="btn ghost" data-tv-focus>‹ Anterior</Link>}
              <span className="page-indicator">Pagina {page}</span>
              <Link href={baseParams({ page: String(page + 1) })} className="btn ghost" data-tv-focus>Următor ›</Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
