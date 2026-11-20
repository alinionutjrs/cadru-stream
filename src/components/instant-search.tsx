"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import type { MediaItem } from "@/lib/tmdb";

/** Căutare instantanee (debounce 220 ms, rezultate în dropdown glass). */
export function InstantSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    timerRef.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { cache: "no-store" });
        const data = (await res.json()) as { results?: MediaItem[] };
        setResults(data.results || []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [query]);

  const submit = () => {
    if (query.trim().length >= 2) {
      setOpen(false);
      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  return (
    <div className="instant-search" ref={boxRef}>
      <div className="search-field">
        <Search size={15} aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          placeholder="Caută filme, seriale…"
          aria-label="Căutare instantanee"
          data-tv-focus
        />
        {query ? (
          <button type="button" className="search-clear" onClick={() => { setQuery(""); setResults([]); }} aria-label="Golește căutarea">
            <X size={14} aria-hidden />
          </button>
        ) : null}
      </div>
      {open && query.trim().length >= 2 ? (
        <div className="search-results" role="listbox" aria-label="Rezultate căutare">
          {loading && <div className="search-note">Se caută…</div>}
          {!loading && !results.length && <div className="search-note">Niciun rezultat.</div>}
          {results.slice(0, 8).map((item) => (
            <Link
              key={`${item.kind}:${item.id}`}
              href={`/watch/${item.kind}/${item.id}`}
              className="search-result"
              onClick={() => setOpen(false)}
              data-tv-focus
            >
              {item.title}
              <span className="search-result-meta">
                {item.release_date?.slice(0, 4)} · {item.kind === "tv" ? "Serial" : "Film"}
                {item.vote_average > 0 ? ` · ${item.vote_average.toLocaleString("ro-RO", { maximumFractionDigits: 1 })}` : ""}
              </span>
            </Link>
          ))}
          {!loading && results.length ? (
            <button type="button" className="search-all" onClick={submit} data-tv-focus>
              Vezi toate rezultatele
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
