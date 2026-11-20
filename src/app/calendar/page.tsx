"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { readWatchlist } from "@/lib/storage/watchlist";
import { normalizeHistory } from "@/lib/storage/profiles";
import { useActiveProfile } from "@/lib/storage/hooks";
import { formatDateRo } from "@/lib/format";

interface CalendarEntry {
  kind: "tv";
  id: number;
  title: string;
  season: number;
  episode: number;
  episodeName: string;
  air_date: string;
  still_path: string | null;
  source: string;
}

/** Calendarul episoadelor pentru serialele urmărite (TMDB + TVmaze, fără chei noi). */
export default function CalendarPage() {
  const profile = useActiveProfile();
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [trackedIds, setTrackedIds] = useState<string[]>([]);

  useEffect(() => {
    const watchlist = readWatchlist(profile.active).filter((item) => item.kind === "tv");
    const history = normalizeHistory(JSON.parse(localStorage.getItem(profileIdKey(profile.active)) || "[]"))
      .filter((h) => h.item.kind === "tv")
      .map((h) => h.item);
    const ids = [...new Set([...watchlist, ...history].map((item) => `tv:${item.id}`))].slice(0, 12);
    setTrackedIds(ids);
    if (!ids.length) {
      setLoading(false);
      return;
    }
    fetch(`/api/calendar?ids=${encodeURIComponent(ids.join(","))}&days=21`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { entries?: CalendarEntry[] }) => setEntries(data.entries || []))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [profile.active]);

  const grouped = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const entry of entries) {
      const day = entry.air_date;
      const list = map.get(day) || [];
      list.push(entry);
      map.set(day, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [entries]);

  return (
    <div className="page-calendar">
      <h1 className="page-title">Calendar episoadelor</h1>
      {!trackedIds.length && !loading ? (
        <p className="empty-note">
          Adaugă seriale în <Link href="/watchlist">Lista mea</Link> sau vizionează un serial pentru a-i vedea episoadele noi aici.
        </p>
      ) : null}
      {loading && <p className="empty-note">Se încarcă calendarul…</p>}
      {!loading && trackedIds.length > 0 && !entries.length && (
        <p className="empty-note">Nu există episoade programate în următoarele 3 săptămâni pentru serialele urmărite.</p>
      )}
      <div className="calendar-days">
        {grouped.map(([day, list]) => (
          <div key={day} className="calendar-day">
            <h2 className="calendar-date">{formatDateRo(day)}</h2>
            <div className="calendar-entries">
              {list.map((entry, i) => (
                <Link key={i} href={`/watch/tv/${entry.id}?s=${entry.season}&e=${entry.episode}`} className="calendar-entry" data-tv-focus>
                  {entry.still_path ? (
                    <Image src={`https://image.tmdb.org/t/p/w300${entry.still_path}`} alt="" fill sizes="120px" className="card-img" />
                  ) : (
                    <span className="card-img empty" />
                  )}
                  <span className="calendar-entry-info">
                    <span className="calendar-entry-title">{entry.title}</span>
                    <span className="calendar-entry-meta">S{entry.season} E{entry.episode} · {entry.episodeName}</span>
                    <span className="calendar-entry-source">{entry.source === "tvmaze" ? "program TVmaze" : "TMDB"}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function profileIdKey(profileId: string): string {
  return profileId === "default" ? "cadru-next.history" : `cadru.profile.${profileId}.cadru-next.history`;
}
