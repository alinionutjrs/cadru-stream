import { isValidItem, type HistoryItem } from "./profiles";

export interface Collection {
  id: string;
  name: string;
  items: HistoryItem["item"][];
}

type WatchlistData = HistoryItem["item"][];
type CollectionsData = Collection[];

export function readWatchlist(profileId: string): WatchlistData {
  try {
    const raw = localStorage.getItem(profileId === "default" ? "cadru-next.watchlist" : `cadru.profile.${profileId}.cadru-next.watchlist`);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidItem).slice(0, 500);
  } catch {
    return [];
  }
}

export function writeWatchlist(profileId: string, items: WatchlistData): boolean {
  try {
    localStorage.setItem(
      profileId === "default" ? "cadru-next.watchlist" : `cadru.profile.${profileId}.cadru-next.watchlist`,
      JSON.stringify(items.filter(isValidItem).slice(0, 500))
    );
    window.dispatchEvent(new Event("cadru-storage"));
    return true;
  } catch {
    return false;
  }
}

export function toggleWatchlist(profileId: string, item: HistoryItem["item"]): boolean {
  const list = readWatchlist(profileId);
  const key = (i: HistoryItem["item"]) => `${i.kind}:${i.id}`;
  const exists = list.some((i) => key(i) === key(item));
  const next = exists ? list.filter((i) => key(i) !== key(item)) : [item, ...list];
  return writeWatchlist(profileId, next);
}

export function inWatchlist(profileId: string, item: HistoryItem["item"]): boolean {
  const key = (i: HistoryItem["item"]) => `${i.kind}:${i.id}`;
  return readWatchlist(profileId).some((i) => key(i) === key(item));
}

export function readCollections(profileId: string): CollectionsData {
  try {
    const raw = localStorage.getItem(profileId === "default" ? "cadru-next.collections" : `cadru.profile.${profileId}.cadru-next.collections`);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && typeof c.id === "string" && typeof c.name === "string" && Array.isArray(c.items))
      .map((c) => ({ id: c.id, name: c.name.slice(0, 60), items: c.items.filter(isValidItem).slice(0, 300) }));
  } catch {
    return [];
  }
}

export function writeCollections(profileId: string, collections: CollectionsData): boolean {
  try {
    localStorage.setItem(
      profileId === "default" ? "cadru-next.collections" : `cadru.profile.${profileId}.cadru-next.collections`,
      JSON.stringify(collections)
    );
    window.dispatchEvent(new Event("cadru-storage"));
    return true;
  } catch {
    return false;
  }
}
