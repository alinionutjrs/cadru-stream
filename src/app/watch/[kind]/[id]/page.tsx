import Link from "next/link";
import { notFound } from "next/navigation";
import { CinemaPlayer } from "@/components/player/CinemaPlayer";
import { getTitle, getSeasonEpisodes, type EpisodeInfo } from "@/lib/catalog";
import { imageUrl, type MediaKind } from "@/lib/tmdb";
import { formatRuntime, formatDateRo, ratingRo } from "@/lib/format";
import { DetailTrailer } from "@/components/detail-trailer";

export const dynamic = "force-dynamic";

interface WatchProps {
  params: Promise<{ kind: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: WatchProps) {
  const { kind, id } = await params;
  if (kind !== "movie" && kind !== "tv") return { title: "Cadru" };
  try {
    const detail = await getTitle(kind, id);
    return { title: `${detail.title} — Cadru`, description: detail.overview.slice(0, 150), robots: { index: false, follow: false } };
  } catch {
    return { title: "Cadru" };
  }
}

export default async function WatchPage({ params, searchParams }: WatchProps) {
  const { kind, id } = await params;
  const query = await searchParams;
  if (kind !== "movie" && kind !== "tv") notFound();
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();

  const mediaKind = kind as MediaKind;
  const season = mediaKind === "tv" ? String(query.s || "1") : "";
  const episode = mediaKind === "tv" ? String(query.e || "1") : "";

  let detail;
  let episodes: EpisodeInfo[] = [];
  let nextEpisode: { href: string; label: string } | null = null;
  try {
    detail = await getTitle(mediaKind, id);
  } catch {
    notFound();
  }
  if (mediaKind === "tv") {
    episodes = await getSeasonEpisodes("tv", id, Number(season) || 1).catch(() => []);
    const currentIdx = episodes.findIndex((e) => String(e.number) === episode);
    if (currentIdx >= 0 && currentIdx < episodes.length - 1) {
      nextEpisode = {
        href: `/watch/tv/${id}?s=${season}&e=${episodes[currentIdx + 1].number}`,
        label: `S${season} E${episodes[currentIdx + 1].number} · ${episodes[currentIdx + 1].name}`,
      };
    }
  }

  const poster = imageUrl(detail.poster_path, "w500");
  const backdrop = imageUrl(detail.backdrop_path, "original");
  const runtimeLabel = detail.runtime ? formatRuntime(detail.runtime) : detail.episode_run_time?.[0] ? formatRuntime(detail.episode_run_time[0]) : null;

  return (
    <div className="page-watch">
      <div className="watch-head" style={backdrop ? { backgroundImage: `linear-gradient(to top, var(--bg) 4%, rgba(7,9,13,.55) 55%, rgba(7,9,13,.3)), url(${backdrop})` } : undefined}>
        <div className="watch-head-inner">
          <Link href="/" className="btn ghost back-link" data-tv-focus>
            ‹ Acasă
          </Link>
          <span className="watch-kind">{detail.kind === "tv" ? "Serial" : "Film"}</span>
          <h1 className="watch-title">{detail.title}</h1>
          <p className="watch-meta">
            {detail.release_date?.slice(0, 4)}
            {runtimeLabel ? ` · ${runtimeLabel}` : ""}
            {detail.vote_average > 0 ? ` · ${ratingRo(detail.vote_average)} TMDB` : ""}
            {detail.genres.length ? ` · ${detail.genres.slice(0, 3).map((g) => g.name).join(", ")}` : ""}
          </p>
          {detail.tagline && <p className="watch-tagline">{detail.tagline}</p>}
        </div>
      </div>

      <div className="player-section" id="player">
        <CinemaPlayer
          title={detail.title}
          item={{ kind: mediaKind, id: Number(id) }}
          poster={poster}
          backdrop={backdrop}
          season={season}
          episode={episode}
          initialProvider="wing"
          autoplay={false}
          imdbId={detail.imdb_id}
          seasons={(detail.seasons || []).map((s) => ({ id: s.id, name: s.name, season_number: s.season_number, episode_count: s.episode_count }))}
          episodes={episodes.map((e) => ({ number: e.number, name: e.name, air_date: e.air_date, still_path: e.still_path, overview: e.overview }))}
          nextEpisodeHref={nextEpisode?.href || null}
          nextEpisodeLabel={nextEpisode?.label || null}
        />
      </div>

      <div className="watch-body">
        <section className="watch-section">
          <h2>Sinopsis</h2>
          <p className="watch-overview">{detail.overview || "Sinopsisul nu este disponibil în română pentru acest titlu."}</p>
          {detail.trailerKey && <DetailTrailer youtubeKey={detail.trailerKey} />}
        </section>

        {detail.cast.length > 0 && (
          <section className="watch-section">
            <h2>Distribuție</h2>
            <div className="cast-row">
              {detail.cast.slice(0, 14).map((member) => (
                <Link key={member.id} href={`/person/${member.id}`} className="cast-card" data-tv-focus>
                  {member.profile_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`https://image.tmdb.org/t/p/w185${member.profile_path}`} alt="" loading="lazy" className="cast-photo" />
                  ) : (
                    <span className="cast-photo empty" />
                  )}
                  <span className="cast-name">{member.name}</span>
                  {member.character && <span className="cast-role">{member.character}</span>}
                </Link>
              ))}
            </div>
          </section>
        )}

        {mediaKind === "tv" && detail.seasons && detail.seasons.length > 0 && (
          <section className="watch-section">
            <h2>Sezoane</h2>
            <div className="season-grid">
              {detail.seasons.map((s) => (
                <Link
                  key={s.id}
                  href={`/watch/tv/${id}?s=${s.season_number}&e=1`}
                  className={`season-card ${String(s.season_number) === season ? "active" : ""}`}
                  data-tv-focus
                >
                  <span className="season-name">{s.name}</span>
                  <span className="season-meta">{s.episode_count} episoade{s.air_date ? ` · ${formatDateRo(s.air_date)}` : ""}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="watch-section">
          <h2>Informații</h2>
          <dl className="watch-facts">
            {detail.status && <div><dt>Status</dt><dd>{detail.status}</dd></div>}
            {runtimeLabel && <div><dt>Durată</dt><dd>{runtimeLabel}</dd></div>}
            {detail.number_of_seasons && <div><dt>Sezoane</dt><dd>{detail.number_of_seasons} · {detail.number_of_episodes} episoade</dd></div>}
            {detail.imdb_id && <div><dt>IMDb</dt><dd className="mono">{detail.imdb_id}</dd></div>}
            {detail.genres.length > 0 && <div><dt>Genuri</dt><dd>{detail.genres.map((g) => g.name).join(", ")}</dd></div>}
          </dl>
        </section>
      </div>
    </div>
  );
}
