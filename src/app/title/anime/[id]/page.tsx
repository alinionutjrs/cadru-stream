import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { aniMedia } from "@/lib/catalog";
import { ShareButton } from "@/components/share-button";

export const dynamic = "force-dynamic";

const BASE = "https://cadru-stream.vercel.app";

const FORMAT_RO: Record<string, string> = {
  TV: "Serial TV",
  TV_SHORT: "Serial scurt",
  MOVIE: "Film",
  SPECIAL: "Special",
  OVA: "OVA",
  ONA: "ONA",
  MUSIC: "Videoclip",
};

const STATUS_RO: Record<string, string> = {
  RELEASING: "în difuzare",
  FINISHED: "finalizat",
  NOT_YET_RELEASED: "viitor",
  CANCELLED: "anulat",
  HIATUS: "în pauză",
};

function cleanText(s?: string | null): string {
  return (s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#039;/g, "'").replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return { title: "Anime" };
  const a = await aniMedia(Number(id));
  if (!a) return { title: "Anime" };
  const name = a.title.romaji || a.title.english || "Anime";
  const description = cleanText(a.description).slice(0, 300);
  const img = a.coverImage?.extraLarge || a.coverImage?.large || undefined;
  return {
    title: `${name} (anime)`,
    description: description || `${name} — anime cu subtitrări pe CADRU STREAM.`,
    alternates: { canonical: `/title/anime/${id}` },
    openGraph: {
      type: "video.tv_show",
      title: name,
      description,
      url: `/title/anime/${id}`,
      images: img ? [{ url: img }] : undefined,
    },
    twitter: { card: "summary_large_image", title: name, description, images: img ? [img] : undefined },
  };
}

export default async function AnimeTitlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  const a = await aniMedia(Number(id));
  if (!a) notFound();

  const name = a.title.romaji || a.title.english || "Anime";
  const altName = a.title.romaji && a.title.english && a.title.romaji !== a.title.english ? a.title.english : "";
  const description = cleanText(a.description);
  const cover = a.coverImage?.extraLarge || a.coverImage?.large;
  const score = a.averageScore ? (a.averageScore / 10).toLocaleString("ro-RO", { maximumFractionDigits: 1 }) : "";
  const searchQuery = a.title.romaji || a.title.english || "";
  const watchHref = `/search?q=${encodeURIComponent(searchQuery)}`;

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": a.format === "MOVIE" ? "Movie" : "TVSeries",
    name,
    alternateName: altName || undefined,
    description: description || undefined,
    image: cover || undefined,
    url: `${BASE}/title/anime/${a.id}`,
    genre: a.genres || undefined,
    ...(a.seasonYear ? { datePublished: `${a.seasonYear}` } : {}),
    ...(a.episodes && a.format !== "MOVIE" ? { numberOfEpisodes: a.episodes } : {}),
  };

  return (
    <div className="page-title">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {a.bannerImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.bannerImage} alt="" className="title-backdrop" aria-hidden />
      )}
      <div className="title-shade" aria-hidden />

      <div className="title-head">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt={name} className="title-poster" />
        ) : (
          <span className="title-poster empty" />
        )}
        <div className="title-info">
          <h1 className="page-title">{name}</h1>
          {altName && <p className="title-tagline">{altName}</p>}
          <p className="title-facts">
            {a.seasonYear ? <span>{a.seasonYear}</span> : ""}
            {a.format ? <span>· {FORMAT_RO[a.format] || a.format}</span> : ""}
            {a.episodes ? <span>· {a.episodes} episoade</span> : ""}
            {score ? <span>· {score} ★ (AniList)</span> : ""}
            {a.status ? <span>· {STATUS_RO[a.status] || a.status}</span> : ""}
          </p>
          <p className="title-genres">
            {(a.genres || []).map((g) => (
              <Link key={g} href={`/explore?type=anime`} className="genre-chip" data-tv-focus>
                {g}
              </Link>
            ))}
          </p>
          {description && <p className="title-overview">{description.slice(0, 900)}</p>}
          <div className="title-actions">
            <Link href={watchHref} className="title-play" data-tv-focus>
              ▶ Opțiuni de vizionare
            </Link>
            <ShareButton url={`${BASE}/title/anime/${a.id}`} title={name} />
          </div>
        </div>
      </div>

      <section className="row" aria-label="Mai multe anime">
        <div className="row-head">
          <h2 className="row-title">Descoperă mai mult</h2>
          <Link href="/explore?type=anime" className="row-more" data-tv-focus>Toate</Link>
        </div>
        <div className="genre-chips">
          {["Acțiune", "Aventuri", "Comedie", "Dramă", "Fantasy", "Romantic", "Sci-Fi"].map((g) => (
            <Link key={g} href={`/search?q=${encodeURIComponent(g + " anime")}`} className="genre-chip" data-tv-focus>
              {g}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
