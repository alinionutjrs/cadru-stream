import type { Metadata } from "next";
import Link from "next/link";
import { vzEpisodes, vzShows } from "@/lib/veziaici";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const catId = Number(id) || 0;
  const show = (await vzShows().catch(() => [])).find((x) => x.id === catId);
  const name = show?.name || "Emisiune românească";
  return {
    title: name,
    description: `Emisiuni și seriale românești: ${name} — episoade complete pe CADRU STREAM.`,
    alternates: { canonical: `/ro-tv/${id}` },
  };
}

export default async function RoTvShowPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const { id } = await params;
  const { page: pageParam } = await searchParams;
  const catId = Number(id) || 0;
  const page = Math.max(1, Number(pageParam || 1));
  const data = await vzEpisodes(catId, page, 15);
  const shows = await vzShows();
  const show = shows.find((s) => s.id === catId);

  if (!data || !data.episodes.length) {
    return (
      <div className="page-explore">
        <Link href="/ro-tv" className="ro-tv-back" data-tv-focus>← Înapoi la emisiuni</Link>
        <h1 className="page-title">Episoadele nu au putut fi încărcate</h1>
        <p className="empty-note">veziaici.net nu răspunde sau emisiunea nu are episoade. Încearcă mai târziu.</p>
      </div>
    );
  }

  return (
    <div className="page-explore">
      <Link href="/ro-tv" className="ro-tv-back" data-tv-focus>← Înapoi la emisiuni</Link>
      <h1 className="page-title">{show?.name || "Emisiune"}</h1>
      <p className="ro-tv-lead">{data.total} episoade · ordonate de la cel mai nou · sursă VeziAici.NET</p>
      <div className="ro-tv-episodes">
        {data.episodes.map((ep) => (
          <Link key={ep.id} href={`/ro-tv/play/${ep.id}`} className="ro-tv-episode" data-tv-focus>
            <span className="ro-tv-ep-thumb">
              {ep.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={ep.thumb} alt="" loading="lazy" />
              ) : (
                <span className="ro-tv-letter">{(show?.name || "E").slice(0, 1).toUpperCase()}</span>
              )}
              <span className="ro-tv-play-badge">▶</span>
            </span>
            <span className="ro-tv-ep-body">
              <span className="ro-tv-ep-title">{ep.title}</span>
              <span className="ro-tv-ep-date">{new Date(ep.date).toLocaleDateString("ro-RO", { day: "numeric", month: "long", year: "numeric" })}</span>
            </span>
          </Link>
        ))}
      </div>
      {data.totalPages > 1 && (
        <div className="ro-tv-pager">
          {page > 1 && <Link href={`/ro-tv/${catId}?page=${page - 1}`} className="btn glass" data-tv-focus>← Mai noi</Link>}
          <span className="ro-tv-page-info">Pagina {page} din {data.totalPages}</span>
          {page < data.totalPages && <Link href={`/ro-tv/${catId}?page=${page + 1}`} className="btn glass" data-tv-focus>Mai vechi →</Link>}
        </div>
      )}
    </div>
  );
}
