import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { tmdbFetchLocalized, imageUrl, genreNameRo } from "@/lib/tmdb";
import { CardsRow } from "@/components/cards";
import { ShareButton } from "@/components/share-button";

export const dynamic = "force-dynamic";

const BASE = "https://cadru-stream.vercel.app";

interface Details {
  id: number;
  title?: string;
  name?: string;
  tagline?: string;
  overview?: string;
  backdrop_path?: string | null;
  poster_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  release_date?: string;
  first_air_date?: string;
  runtime?: number;
  episode_run_time?: number[];
  genres?: { id: number }[];
  status?: string;
  number_of_seasons?: number;
  number_of_episodes?: number;
  credits?: { cast?: { id: number; name: string; character?: string; profile_path?: string | null }[] };
  similar?: {
    results?: {
      id: number;
      title?: string;
      name?: string;
      poster_path?: string | null;
      vote_average?: number;
      release_date?: string;
      first_air_date?: string;
    }[];
  };
}

function year(d?: string) {
  return d ? d.slice(0, 4) : "";
}

export async function generateMetadata({ params }: { params: Promise<{ kind: string; id: string }> }): Promise<Metadata> {
  const { kind, id } = await params;
  if ((kind !== "movie" && kind !== "tv") || !/^[1-9]\d{0,9}$/.test(id)) return { title: "Titlu" };
  try {
    const t = await tmdbFetchLocalized<Details>(`/${kind}/${id}`, { params: { append_to_response: "credits" }, ttl: 1800 });
    const name = t.title || t.name || "Titlu";
    const overview = (t.overview || "").slice(0, 300);
    const poster = imageUrl(t.poster_path, "w500") || undefined;
    return {
      title: name,
      description: overview || `${name} — vezi pe CADRU STREAM cu subtitrări românești.`,
      alternates: { canonical: `/title/${kind}/${id}` },
      openGraph: {
        type: kind === "movie" ? "video.movie" : "video.tv_show",
        title: name,
        description: overview,
        url: `/title/${kind}/${id}`,
        images: poster ? [{ url: poster }] : undefined,
      },
      twitter: { card: "summary_large_image", title: name, description: overview, images: poster ? [poster] : undefined },
    };
  } catch {
    return { title: "Titlu" };
  }
}

export default async function TitlePage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if ((kind !== "movie" && kind !== "tv") || !/^[1-9]\d{0,9}$/.test(id)) notFound();

  let t: Details;
  try {
    t = await tmdbFetchLocalized<Details>(`/${kind}/${id}`, { params: { append_to_response: "credits,similar" }, ttl: 1800 });
  } catch {
    notFound();
  }
  const name = t.title || t.name || "Titlu";
  const kindK: "movie" | "tv" = kind === "tv" ? "tv" : "movie";
  const date = t.release_date || t.first_air_date || "";
  const runtime = kind === "movie" ? t.runtime : t.episode_run_time?.[0];
  const seasons = t.number_of_seasons;
  const episodes = t.number_of_episodes;
  const cast = (t.credits?.cast || []).slice(0, 12);
  const similar = (t.similar?.results || [])
    .filter((s) => s.title || s.name)
    .slice(0, 14)
    .map((s) => ({
      id: s.id,
      kind: kindK,
      title: s.title || s.name || "",
      overview: "",
      poster_path: s.poster_path ?? null,
      backdrop_path: null,
      release_date: s.release_date || s.first_air_date || "",
      vote_average: s.vote_average || 0,
    }));

  // JSON-LD (schema.org) — randat în pagină, nu în generateMetadata
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": kindK === "movie" ? "Movie" : "TVSeries",
    name,
    description: t.overview || undefined,
    image: imageUrl(t.poster_path, "w780") || undefined,
    url: `${BASE}/title/${kind}/${id}`,
    genre: (t.genres || []).map((g) => genreNameRo(g.id)),
    ...(date ? { datePublished: date } : {}),
    ...(kindK === "tv" && seasons ? { numberOfEpisodes: episodes } : {}),
  };
  if (t.vote_average && (t.vote_count || 0) >= 10) {
    jsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Math.round(t.vote_average * 10) / 10,
      ratingCount: t.vote_count,
      bestRating: 10,
    };
  }

  return (
    <div className="page-title">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {t.backdrop_path && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl(t.backdrop_path, "w1280") || ""} alt="" className="title-backdrop" aria-hidden />
      )}
      <div className="title-shade" aria-hidden />

      <div className="title-head">
        {t.poster_path ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl(t.poster_path, "w500") || ""} alt={name} className="title-poster" />
        ) : (
          <span className="title-poster empty" />
        )}
        <div className="title-info">
          <h1 className="page-title">{name}</h1>
          {t.tagline && <p className="title-tagline">{t.tagline}</p>}
          <p className="title-facts">
            {date && <span>{year(date)}</span>}
            {runtime ? <span>· {runtime} min</span> : ""}
            {kindK === "tv" && seasons ? <span>· {seasons} sezoane{episodes ? ` · ${episodes} episoade` : ""}</span> : ""}
            {t.vote_average ? <span>· {(t.vote_average / 10).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} ★</span> : ""}
            {t.status === "Released" || t.status === "Ended" ? <span>· disponibil</span> : ""}
          </p>
          <p className="title-genres">
            {(t.genres || []).map((g) => (
              <Link key={g.id} href={`/explore?type=${kind}&genre=${g.id}`} className="genre-chip" data-tv-focus>
                {genreNameRo(g.id)}
              </Link>
            ))}
          </p>
          {t.overview && <p className="title-overview">{t.overview.slice(0, 900)}</p>}
          <div className="title-actions">
            <Link
              href={kindK === "tv" ? `/watch/tv/${id}?s=1&e=1` : `/watch/movie/${id}`}
              className="title-play"
              data-tv-focus
            >
              ▶ Vezi playerul
            </Link>
            <Link href={`/explore?type=${kind}&sort=trending`} className="title-more" data-tv-focus>
              Explorare
            </Link>
            <ShareButton url={`${BASE}/title/${kindK}/${id}`} title={name} />
          </div>
        </div>
      </div>

      {cast.length > 0 && (
        <section className="row" aria-label="Distribuție">
          <div className="row-head">
            <h2 className="row-title">Distribuție</h2>
          </div>
          <div className="title-cast">
            {cast.map((c) => (
              <Link key={c.id} href={`/person/${c.id}`} className="cast-chip" data-tv-focus>
                {c.profile_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imageUrl(c.profile_path, "w185") || ""} alt="" loading="lazy" />
                ) : (
                  <span className="cast-empty" aria-hidden>{c.name.slice(0, 1)}</span>
                )}
                <span className="cast-name">{c.name}</span>
                {c.character && <span className="cast-role">{c.character}</span>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {similar.length > 0 && <CardsRow items={similar} title="Titluri similare" href={`/explore?type=${kindK}`} wide={false} />}
    </div>
  );
}
