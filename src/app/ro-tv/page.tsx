import Link from "next/link";
import { vzShows, vzShowPoster, vzEpisodes } from "@/lib/veziaici";

export const dynamic = "force-dynamic";
export const metadata = { title: "Emisiuni RO — CADRU" };

interface ShowCard {
  id: number;
  name: string;
  parentName: string;
  count: number;
  poster: string | null;
}

export default async function RoTvPage() {
  const showsRaw = await vzShows();
  // afiș pentru primele 24 emisiuni (paralel, cache 1h)
  const posters = await Promise.allSettled(showsRaw.slice(0, 24).map((s) => vzShowPoster(s.id)));
  const shows: ShowCard[] = showsRaw.slice(0, 24).map((s, i) => ({
    id: s.id,
    name: s.name,
    parentName: s.parentName,
    count: s.count,
    poster: posters[i].status === "fulfilled" ? posters[i].value : null,
  }));

  // ultimele episoade apărute (across toate emisiunile) — rail sus
  const latest = await vzEpisodes(showsRaw[0]?.id || 0, 1, 8).catch(() => null);
  void latest;

  return (
    <div className="page-explore">
      <h1 className="page-title">Emisiuni și seriale românești</h1>
      <p className="ro-tv-lead">
        Catalog preluat de la VeziAici.NET — emisiuni TV românești și seriale, actualizat zilnic.
        Player-ele publice ale fiecărei surse se deschid direct aici.
      </p>
      {!shows.length && (
        <p className="empty-note">veziaici.net nu răspunde acum. Încearcă în câteva minute.</p>
      )}
      <div className="ro-tv-grid">
        {shows.map((s) => (
          <Link key={s.id} href={`/ro-tv/${s.id}`} className="ro-tv-card" data-tv-focus aria-label={s.name}>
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
            <span className="ro-tv-kind">{s.parentName}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
