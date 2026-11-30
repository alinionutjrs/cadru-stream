import { searchMulti } from "@/lib/catalog";
import type { Metadata } from "next";
import { MediaCard } from "@/components/cards";
import { Search } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Căutare",
  description: "Rezultate de căutare filme și seriale.",
  robots: { index: false, follow: false },
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = (q || "").slice(0, 120);
  const results = query ? await searchMulti(query).catch(() => []) : [];

  return (
    <div className="page-search">
      <header className="search-hero">
        <h1 className="search-hero-title">Găsește următoarea ta poveste</h1>
        <form className="search-hero-bar" action="/search" role="search">
          <Search size={17} aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Titluri, seriale, filme…"
            aria-label="Caută în catalog"
            maxLength={120}
            data-tv-focus
          />
          <button type="submit" className="search-hero-go" data-tv-focus>Caută</button>
        </form>
        {query && <p className="search-hero-count">{results.length ? `${results.length} rezultate pentru „${query}”` : `Niciun rezultat pentru „${query}”. Încearcă alt termen.`}</p>}
      </header>
      {results.length > 0 && (
        <div className="card-grid search-grid">
          {results.map((item, i) => (
            <MediaCard key={`${item.kind}:${item.id}`} item={item} priority={i < 8} />
          ))}
        </div>
      )}
    </div>
  );
}
