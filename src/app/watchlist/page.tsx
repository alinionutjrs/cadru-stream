"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, FolderPlus, X } from "lucide-react";

import { readWatchlist, readCollections, writeCollections, toggleWatchlist, type Collection } from "@/lib/storage/watchlist";
import { isValidItem, type HistoryItem } from "@/lib/storage/profiles";
import { useActiveProfile } from "@/lib/storage/hooks";
import type { MediaItem } from "@/lib/tmdb";

/** Lista mea + colecții personalizate (datele originale CADRU se păstrează). */
export default function WatchlistPage() {
  const profile = useActiveProfile();
  const [, forceUpdate] = useState(0);
  const refresh = () => forceUpdate((n) => n + 1);
  // Citim localStorage DOAR după montare — citirea în timpul randării produce
  // mismatch de hidratare (#418) când există deja elemente salvate.
  const [watchlist, setWatchlist] = useState<ReturnType<typeof readWatchlist>>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  useEffect(() => {
    setWatchlist(readWatchlist(profile.active));
    setCollections(readCollections(profile.active));
  }, [profile.active, forceUpdate]);
  const [newCollection, setNewCollection] = useState("");
  const [titles, setTitles] = useState<Record<string, MediaItem>>({});

  const ids = [...new Set([...watchlist, ...collections.flatMap((c) => c.items)].map((item) => `${item.kind}:${item.id}`))];
  const missing = ids.filter((key) => !titles[key]).slice(0, 30);

  useMemo(() => {
    if (!missing.length) return;
    Promise.all(
      missing.map(async (key) => {
        const [kind, id] = key.split(":");
        try {
          const res = await fetch(`/api/tmdb/${kind}/${id}?language=ro-RO`, { cache: "force-cache" });
          if (!res.ok) return null;
          const data = (await res.json()) as MediaItem;
          return { key, data };
        } catch {
          return null;
        }
      })
    ).then((results) => {
      setTitles((prev) => {
        const next = { ...prev };
        for (const r of results) if (r) next[r.key] = r.data;
        return next;
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(",")]);

  const removeFromList = (item: HistoryItem["item"]) => {
    toggleWatchlist(profile.active, item);
    refresh();
  };

  const createCollection = () => {
    const name = newCollection.trim().slice(0, 60);
    if (!name) return;
    const next: Collection[] = [...collections, { id: crypto.randomUUID(), name, items: [] }];
    writeCollections(profile.active, next);
    setNewCollection("");
    refresh();
  };

  const deleteCollection = (id: string) => {
    writeCollections(profile.active, collections.filter((c) => c.id !== id));
    refresh();
  };

  const addToCollection = (collectionId: string, item: HistoryItem["item"]) => {
    writeCollections(
      profile.active,
      collections.map((c) =>
        c.id === collectionId && !c.items.some((i) => i.kind === item.kind && i.id === item.id)
          ? { ...c, items: [item, ...c.items].slice(0, 300) }
          : c
      )
    );
    refresh();
  };

  return (
    <div className="page-watchlist">
      <h1 className="page-title">Lista mea</h1>
      {!watchlist.length && (
        <div className="lists-empty">
          <div className="lists-empty-card" aria-hidden>
            <span className="lists-empty-plus">+</span>
          </div>
          <h2 className="lists-empty-title">Începe prima ta listă</h2>
          <p className="lists-empty-desc">Salvează filme și seriale pentru mai târziu, ține-le pe toate la un loc sau adaugă-le în colecții.</p>
          <div className="lists-empty-actions">
            <Link href="/explore?type=movie" className="btn primary lists-cta" data-tv-focus>Explorează titluri</Link>
            <Link href="/explore?type=tv" className="btn glass lists-cta" data-tv-focus>Vezi seriale</Link>
          </div>
        </div>
      )}
      <div className="card-grid">
        {watchlist.map((item) => {
          const key = `${item.kind}:${item.id}`;
          const meta = titles[key];
          return (
            <div key={key} className="media-card" data-tv-focus>
              <Link href={`/watch/${item.kind}/${item.id}`} className="card-link" aria-label={meta?.title || key}>
                <span className="card-frame">
                  {meta?.poster_path || meta?.backdrop_path ? (
                    <Image src={`https://image.tmdb.org/t/p/w500${meta.backdrop_path || meta.poster_path}`} alt="" fill sizes="200px" className="card-img" />
                  ) : (
                    <span className="card-img empty" />
                  )}
                </span>
                <span className="card-title">{meta?.title || key}</span>
                <span className="card-meta">{meta?.release_date?.slice(0, 4) || ""} · {item.kind === "tv" ? "Serial" : "Film"}</span>
              </Link>
              <div className="card-actions">
                <button type="button" className="card-save" onClick={() => { removeFromList(item); }} aria-label="Elimină din listă" data-tv-focus>
                  <Trash2 size={13} aria-hidden />
                </button>
                {collections.length > 0 && (
                  <details className="add-collection">
                    <summary aria-label="Adaugă în colecție"><FolderPlus size={13} aria-hidden /></summary>
                    <div className="add-collection-menu">
                      {collections.map((c) => (
                        <button key={c.id} type="button" onClick={() => addToCollection(c.id, item)} data-tv-focus>{c.name}</button>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="section-title">Colecții</h2>
      <div className="collection-create">
        <input
          type="text"
          value={newCollection}
          onChange={(e) => setNewCollection(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") createCollection(); }}
          placeholder="Numele colecției noi…"
          maxLength={60}
          aria-label="Numele colecției noi"
          data-tv-focus
        />
        <button type="button" className="btn primary" onClick={createCollection} data-tv-focus>
          <Plus size={15} aria-hidden /> Creează
        </button>
      </div>
      <div className="collection-list">
        {collections.map((c) => (
          <div key={c.id} className="collection-row" data-tv-focus>
            <div className="collection-row-info">
              <span className="collection-name">{c.name}</span>
              <span className="collection-kind">{c.items.length} titluri</span>
            </div>
            <button type="button" className="icon-btn danger" onClick={() => deleteCollection(c.id)} aria-label={`Șterge colecția ${c.name}`} data-tv-focus>
              <X size={15} aria-hidden />
            </button>
          </div>
        ))}
        {!collections.length && <p className="empty-note">Nu ai încă colecții. Creează una mai sus și grupați titlurile cum vrei.</p>}
      </div>
    </div>
  );
}
