"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Search, X } from "lucide-react";
import type { SearchPerson } from "@/lib/catalog";
import type { MediaItem } from "@/lib/tmdb";

/** Căutare instantanee (debounce 220 ms, rezultate în dropdown glass). */
export function InstantSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MediaItem[]>([]);
  const [persons, setPersons] = useState<SearchPerson[]>([]);
  const [actorView, setActorView] = useState<SearchPerson | null>(null);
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
    setActorView(null);
    if (query.trim().length < 2) {
      setResults([]);
      setPersons([]);
      return;
    }
    timerRef.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { cache: "no-store" });
        const data = (await res.json()) as { results?: MediaItem[]; persons?: SearchPerson[] };
        setResults(data.results || []);
        setPersons(data.persons || []);
      } catch {
        setResults([]);
        setPersons([]);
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
          placeholder="Caută filme, seriale, actori…"
          aria-label="Căutare instantanee"
          data-tv-focus
        />
        {query ? (
          <button type="button" className="search-clear" onClick={() => { setQuery(""); setResults([]); setPersons([]); setActorView(null); }} aria-label="Golește căutarea">
            <X size={14} aria-hidden />
          </button>
        ) : null}
      </div>
      {open && query.trim().length >= 2 ? (
        <div className="search-results" role="listbox" aria-label="Rezultate căutare">
          {loading && <div className="search-note">Se caută…</div>}
          {!loading && actorView ? (
            <>
              <button type="button" className="search-actor-back" onClick={() => { setActorView(null); }} data-tv-focus>
                <ChevronLeft size={13} aria-hidden /> Înapoi la rezultate
              </button>
              <div className="search-note search-actor-head">Titluri cu {actorView.name}</div>
            </>
          ) : null}
          {!loading && !actorView && persons.length > 0 && (
            <div className="search-actors" role="group" aria-label="Persoane potrivite">
              {persons.slice(0, 3).map((p) => (
                <button
                  key={`person:${p.id}`}
                  type="button"
                  className="search-actor"
                  onClick={async () => {
                    setActorView(p);
                    setLoading(true);
                    try {
                      const res = await fetch(`/api/search?person=${p.id}`, { cache: "no-store" });
                      const data = (await res.json()) as { results?: MediaItem[] };
                      setResults(data.results || []);
                    } catch {
                      setResults([]);
                    } finally {
                      setLoading(false);
                    }
                  }}
                  data-tv-focus
                >
                  {p.profile_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`https://image.tmdb.org/t/p/w185${p.profile_path}`} alt="" className="search-actor-avatar" />
                  ) : (
                    <span className="search-actor-avatar empty" aria-hidden />
                  )}
                  <span className="search-actor-name">{p.name}</span>
                  <span className="search-actor-role">{p.department === "Directing" ? "Regizor" : "Actor"}</span>
                </button>
              ))}
            </div>
          )}
          {!loading && !actorView && !results.length && !persons.length && <div className="search-note">Niciun rezultat.</div>}
          {!loading && actorView && !results.length && <div className="search-note">Niciun titlu găsit.</div>}
          {results.slice(0, actorView ? 12 : 8).map((item) => (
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
