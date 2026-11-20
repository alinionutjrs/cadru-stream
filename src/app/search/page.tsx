import { searchMulti } from "@/lib/catalog";
import { MediaCard } from "@/components/cards";

export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = (q || "").slice(0, 120);
  const results = query ? await searchMulti(query).catch(() => []) : [];

  return (
    <div className="page-search">
      <h1 className="page-title">{query ? `Rezultate pentru „${query}”` : "Caută"}</h1>
      {results.length ? (
        <div className="card-grid">
          {results.map((item, i) => (
            <MediaCard key={`${item.kind}:${item.id}`} item={item} priority={i < 8} />
          ))}
        </div>
      ) : (
        <p className="empty-note">{query ? "Niciun rezultat. Încearcă alt termen." : "Folosește câmpul de căutare din header."}</p>
      )}
    </div>
  );
}
