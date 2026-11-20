"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";

import { normalizeHistory, type HistoryItem } from "@/lib/storage/profiles";
import { useActiveProfile, useStorageField } from "@/lib/storage/hooks";
import { formatRelativeRo, formatTimecode } from "@/lib/format";

/** Istoricul profilului activ, cu ștergere individuală și legături rapide. */
export default function HistoryPage() {
  const profile = useActiveProfile();
  const [history, setHistory] = useStorageField<HistoryItem[]>("cadru-next.history");
  const [confirmAll, setConfirmAll] = useState(false);
  const entries = useMemo(() => normalizeHistory(history).sort((a, b) => b.updated - a.updated), [history]);

  const removeEntry = (entry: HistoryItem) => {
    const keyOf = (h: HistoryItem) => [h.item.kind, h.item.id, h.season || "", h.episode || ""].join(":");
    setHistory(entries.filter((h) => keyOf(h) !== keyOf(entry)));
  };

  const clearAll = () => {
    setHistory([]);
    setConfirmAll(false);
  };

  return (
    <div className="page-history">
      <div className="page-head">
        <h1 className="page-title">Istoric vizionări</h1>
        {entries.length > 0 && (
          confirmAll ? (
            <span className="confirm-row">
              <span>Ștergi tot istoricul profilului?</span>
              <button type="button" className="btn danger" onClick={clearAll} data-tv-focus>Da, șterge</button>
              <button type="button" className="btn ghost" onClick={() => setConfirmAll(false)} data-tv-focus>Anulează</button>
            </span>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setConfirmAll(true)} data-tv-focus>Golește istoricul</button>
          )
        )}
      </div>
      {!entries.length && <p className="empty-note">Nicio vizionare înregistrată pentru profilul activ.</p>}
      <div className="history-list">
        {entries.map((entry) => {
          const key = `${entry.item.kind}:${entry.item.id}`;
          const href = entry.item.kind === "tv" && entry.season ? `/watch/tv/${entry.item.id}?s=${entry.season}&e=${entry.episode || "1"}` : `/watch/${entry.item.kind}/${entry.item.id}`;
          const pct = entry.duration > 0 ? Math.min(100, Math.round((entry.time / entry.duration) * 100)) : 0;
          return (
            <div key={key + (entry.season || "") + (entry.episode || "")} className="history-row" data-tv-focus>
              <Link href={href} className="history-poster" aria-label={`Deschide ${key}`}>
                <span className="card-img empty" />
              </Link>
              <div className="history-info">
                <Link href={href} className="history-title">Titlu {key}</Link>
                <span className="history-meta">
                  {entry.item.kind === "tv" && entry.season ? `S${entry.season} E${entry.episode} · ` : ""}
                  {entry.completed ? "Vizionat complet" : `${pct}% · ${formatTimecode(Math.max(0, entry.duration - entry.time))} rămase`}
                  {" · "}
                  {formatRelativeRo(entry.updated)}
                  {entry.provider ? ` · sursa ${entry.provider}` : ""}
                </span>
                <div className="history-bar"><span style={{ width: `${pct}%` }} /></div>
              </div>
              <button type="button" className="icon-btn danger" onClick={() => removeEntry(entry)} aria-label="Șterge din istoric" data-tv-focus>
                <Trash2 size={15} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
