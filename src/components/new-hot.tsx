"use client";

import Link from "next/link";
import Image from "next/image";
import { useMemo, useState } from "react";
import { Bell, BellOff } from "lucide-react";

import type { MediaItem } from "@/lib/tmdb";
import { useStorageField } from "@/lib/storage/hooks";

export interface ReminderEntry {
  item: { kind: "movie" | "tv"; id: number };
  title: string;
  release_date: string;
  poster_path: string | null;
  updated: number;
}

type Tab = "trending" | "upcoming" | "reminders";

function isUpcoming(item: MediaItem): boolean {
  if (!item.release_date) return false;
  return new Date(item.release_date).getTime() > Date.now();
}

function dateLabelRo(date: string): string {
  if (!date) return "";
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ro-RO", { day: "numeric", month: "long", year: "numeric" });
}

/** Nou & Popular (§9.33, patern Nightflix „New & Hot with release reminders”). */
export function NewHotTabs({ trending, upcoming }: { trending: MediaItem[]; upcoming: MediaItem[] }) {
  const [tab, setTab] = useState<Tab>("trending");
  const [reminders, setReminders] = useStorageField<ReminderEntry[]>("cadru-next.reminders");
  const list = useMemo(() => (Array.isArray(reminders) ? reminders : []), [reminders]);
  const reminderKeys = useMemo(() => new Set(list.map((r) => `${r.item.kind}:${r.item.id}`)), [list]);

  const toggleReminder = (item: MediaItem) => {
    const key = `${item.kind}:${item.id}`;
    if (reminderKeys.has(key)) {
      setReminders(list.filter((r) => `${r.item.kind}:${r.item.id}` !== key));
    } else {
      setReminders([
        {
          item: { kind: item.kind, id: item.id },
          title: item.title,
          release_date: item.release_date || "",
          poster_path: item.poster_path || null,
          updated: Date.now(),
        },
        ...list,
      ]);
    }
  };

  const tabs: [Tab, string][] = [
    ["trending", "În tendințe"],
    ["upcoming", "Apare curând"],
    ["reminders", `Amintirile mele${list.length ? ` (${list.length})` : ""}`],
  ];

  return (
    <div className="nh-wrap">
      <div className="nh-tabs" role="tablist" aria-label="Secțiuni Nou și Popular">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`nh-tab ${tab === id ? "active" : ""}`}
            onClick={() => setTab(id)}
            data-tv-focus
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "trending" && (
        <div className="search-grid nh-grid">
          {trending.slice(0, 24).map((item) => (
            <RemindableCard
              key={`t-${item.kind}:${item.id}`}
              item={item}
              upcoming={false}
              active={reminderKeys.has(`${item.kind}:${item.id}`)}
              onToggle={() => toggleReminder(item)}
            />
          ))}
        </div>
      )}

      {tab === "upcoming" && (
        <div className="search-grid nh-grid">
          {upcoming.filter(isUpcoming).slice(0, 24).map((item) => (
            <RemindableCard
              key={`u-${item.kind}:${item.id}`}
              item={item}
              upcoming
              active={reminderKeys.has(`${item.kind}:${item.id}`)}
              onToggle={() => toggleReminder(item)}
            />
          ))}
        </div>
      )}

      {tab === "reminders" && (
        <>
          {!list.length && <p className="nh-empty">Niciun memento. Adaugă titluri din „Apare curând” cu butonul „Amintește-mi”.</p>}
          <div className="search-grid nh-grid">
            {list.map((r) => (
              <RemindableCard
                key={`r-${r.item.kind}:${r.item.id}`}
                item={{ kind: r.item.kind, id: r.item.id, title: r.title, overview: "", release_date: r.release_date, poster_path: r.poster_path } as MediaItem}
                upcoming={r.release_date ? new Date(r.release_date).getTime() > Date.now() : false}
                active
                onToggle={() =>
                  setReminders(list.filter((x) => `${x.item.kind}:${x.item.id}` !== `${r.item.kind}:${r.item.id}`))
                }
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function RemindableCard({
  item,
  upcoming,
  active,
  onToggle,
}: {
  item: MediaItem;
  upcoming: boolean;
  active: boolean;
  onToggle: () => void;
}) {
  const { kind, id, title } = item;
  const dateLabel = dateLabelRo(item.release_date || "");
  return (
    <div className="nh-card" data-tv-focus>
      <Link href={`/watch/${kind}/${id}`} className="nh-link" aria-label={`${title} — deschide`}>
        <span className="nh-poster">
          {item.poster_path ? (
            <Image src={`https://image.tmdb.org/t/p/w500${item.poster_path}`} alt="" fill sizes="200px" className="nh-img" />
          ) : (
            <span className="nh-img empty" aria-hidden />
          )}
          {upcoming && <span className="nh-soon">Apare curând</span>}
        </span>
        <span className="nh-title">{title}</span>
        <span className="nh-meta">{dateLabel} · {kind === "tv" ? "Serial" : "Film"}</span>
      </Link>
      <button
        type="button"
        className={`nh-bell ${active ? "active" : ""}`}
        aria-label={active ? `Elimină memento pentru ${title}` : `Amintește-mi de ${title}`}
        aria-pressed={active}
        onClick={(e) => { e.preventDefault(); onToggle(); }}
        data-tv-focus
      >
        {active ? <BellOff size={13} aria-hidden /> : <Bell size={13} aria-hidden />}
        {active ? "Memento activ" : "Amintește-mi"}
      </button>
    </div>
  );
}
