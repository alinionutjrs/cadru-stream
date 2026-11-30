import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { tmdbFetchLocalized, imageUrl } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

interface CreditItem {
  id: number;
  kind: "movie" | "tv";
  title: string;
  poster_path: string | null;
  character?: string;
  release_date: string;
  vote_average: number;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return { title: "Persoană" };
  try {
    const p = await tmdbFetchLocalized<{ name: string; biography?: string; profile_path?: string | null }>(`/person/${id}`, { ttl: 1800 });
    const img = p.profile_path ? imageUrl(p.profile_path, "w500") || undefined : undefined;
    return {
      title: p.name,
      description: (p.biography || "").slice(0, 300) || `Filme și seriale cu ${p.name} pe CADRU STREAM.`,
      alternates: { canonical: `/person/${id}` },
      openGraph: { title: p.name, images: img ? [{ url: img }] : undefined },
    };
  } catch {
    return { title: "Persoană" };
  }
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();

  const person = await tmdbFetchLocalized<{
    name: string; biography?: string; birthday?: string; deathday?: string;
    place_of_birth?: string; profile_path?: string | null;
    combined_credits?: {
      cast?: {
        id: number; media_type?: string; title?: string; name?: string;
        poster_path?: string | null; character?: string;
        release_date?: string; first_air_date?: string; vote_average?: number;
      }[];
    };
  }>(`/person/${id}`, { params: { append_to_response: "combined_credits" }, ttl: 1800 });

  const credits: CreditItem[] = (person.combined_credits?.cast || [])
    .filter((c) => (c.media_type === "movie" || c.media_type === "tv") && (c.title || c.name))
    .map((c) => ({
      id: c.id,
      kind: c.media_type === "tv" ? "tv" : "movie",
      title: c.title || c.name || "",
      poster_path: c.poster_path ?? null,
      character: c.character,
      release_date: c.release_date || c.first_air_date || "",
      vote_average: c.vote_average || 0,
    }));
  credits.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));

  return (
    <div className="page-person">
      <div className="person-head">
        {person.profile_path ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl(person.profile_path, "w185") || ""} alt="" className="person-photo" />
        ) : (
          <span className="person-photo empty" />
        )}
        <div className="person-info">
          <h1 className="page-title">{person.name}</h1>
          <p className="person-meta">
            {person.birthday ? `Născut(ă): ${person.birthday}` : ""}
            {person.deathday ? ` · Decedat(ă): ${person.deathday}` : ""}
            {person.place_of_birth ? ` · ${person.place_of_birth}` : ""}
          </p>
          {person.biography && <p className="person-bio">{person.biography.slice(0, 700)}</p>}
        </div>
      </div>
      <h2 className="section-title">Apare în</h2>
      <div className="card-grid">
        {credits.slice(0, 24).map((credit) => (
          <Link key={`${credit.kind}:${credit.id}`} href={`/watch/${credit.kind}/${credit.id}`} className="media-card" data-tv-focus>
            <span className="card-link">
              <span className="card-frame">
                {credit.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`https://image.tmdb.org/t/p/w500${credit.poster_path}`} alt="" loading="lazy" className="card-img cover" />
                ) : (
                  <span className="card-img empty" />
                )}
              </span>
              <span className="card-title">{credit.title}</span>
              <span className="card-meta">{credit.character || credit.release_date.slice(0, 4)}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
