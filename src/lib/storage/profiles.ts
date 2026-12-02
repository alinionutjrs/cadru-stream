/**
 * UserPreferences & ProfileManager — stocare compatibilă cu aplicația CADRU
 * originală. CHEILE NU SE SCHIMBĂ: utilizatorii își păstrează profilurile,
 * istoricul, progresul, lista personală și preferințele.
 *
 * - Registry profiluri: cadru.profiles.v1
 * - Câmpuri per profil (profil implicit = cheia directă; alte profiluri =
 *   cadru.profile.<id>.<field>) — exact ca în original.
 */

export const STORAGE_FIELDS = [
  "cadru-next.watchlist",
  "cadru-next.collections",
  "cadru-next.progress",
  "cadru-next.history",
  "cadru-next.player-settings",
  "cadru-next.searches",
  "cadru-next.tv-mode",
  "cadru-next.preferences",
  // câmpuri noi (v2) — nu există în original, adăugate fără migrare distructivă:
  "cadru-next.sub-offsets",
  "cadru-next.reminders",
] as const;

export type StorageField = (typeof STORAGE_FIELDS)[number];

export interface ProfileEntry {
  id: string; // "default" sau UUID v4
  name: string;
}

export interface ProfileRegistry {
  active: string;
  profiles: ProfileEntry[];
}

const PROFILES_KEY = "cadru.profiles.v1";
const PROFILE_PREFIX = "cadru.profile.";

/* Snapshot-uri STABILE pentru useSyncExternalStore: readProfiles()/readField()
   trebuie să returneze ACEEASI referință între apeluri când datele nu s-au
   schimbat (altfel React #185 „Maximum update depth exceeded”). Cache-ul se
   invalidează la scriere și se re-chechează automat când raw-ul din
   localStorage se schimbă (inclusiv din altă tab, prin evenimentul „storage”). */

const DEFAULT_REGISTRY: ProfileRegistry = { active: "default", profiles: [{ id: "default", name: "Profil" }] };

let profilesRawCache: string | null | undefined = undefined;
let profilesValueCache: ProfileRegistry = DEFAULT_REGISTRY;

function parseProfilesRaw(raw: string | null): ProfileRegistry {
  if (raw === null) return DEFAULT_REGISTRY;
  try {
    const parsed = JSON.parse(raw) as ProfileRegistry;
    const valid =
      parsed &&
      Array.isArray(parsed.profiles) &&
      parsed.profiles.length > 0 &&
      parsed.profiles.length <= 8 &&
      parsed.profiles.every((p) => p && /^(default|[a-f0-9-]{36})$/.test(p.id) && typeof p.name === "string" && p.name.length > 0 && p.name.length <= 40) &&
      new Set(parsed.profiles.map((p) => p.id)).size === parsed.profiles.length &&
      parsed.profiles.some((p) => p.id === "default") &&
      parsed.profiles.some((p) => p.id === parsed.active);
    if (valid) return parsed;
  } catch {
    // cadem la profilul implicit
  }
  return DEFAULT_REGISTRY;
}

export function storageKeyFor(field: StorageField, profileId: string): string {
  return profileId === "default" ? field : `${PROFILE_PREFIX}${profileId}.${field}`;
}

export function readProfiles(): ProfileRegistry {
  let raw: string | null;
  try {
    raw = localStorage.getItem(PROFILES_KEY);
  } catch {
    return DEFAULT_REGISTRY;
  }
  if (profilesRawCache !== raw) {
    profilesRawCache = raw;
    profilesValueCache = parseProfilesRaw(raw);
  }
  return profilesValueCache;
}

export function writeProfiles(registry: ProfileRegistry): string | null {
  const existing = readProfiles();
  const valid =
    registry &&
    Array.isArray(registry.profiles) &&
    registry.profiles.length > 0 &&
    registry.profiles.length <= 8 &&
    registry.profiles.every((p) => p && /^(default|[a-f0-9-]{36})$/.test(p.id) && typeof p.name === "string" && p.name.length > 0 && p.name.length <= 40) &&
    new Set(registry.profiles.map((p) => p.id)).size === registry.profiles.length &&
    registry.profiles.some((p) => p.id === "default") &&
    registry.profiles.some((p) => p.id === registry.active);
  if (!valid) return "Date profil invalide.";
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(registry));
    profilesRawCache = undefined;
    profilesValueCache = DEFAULT_REGISTRY;
    window.dispatchEvent(new Event("cadru-profile"));
    return null;
  } catch {
    return "Stocarea nu este disponibilă în acest browser.";
  }
}

const fieldCache = new Map<string, { raw: string | null; value: unknown }>();

export function readField<T>(field: StorageField, profileId: string): T | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(storageKeyFor(field, profileId));
  } catch {
    return null;
  }
  const cacheKey = `${profileId}|${field}`;
  const hit = fieldCache.get(cacheKey);
  if (hit && hit.raw === raw) return hit.value as T | null;
  let value: T | null = null;
  if (raw !== null) {
    try {
      value = JSON.parse(raw) as T;
    } catch {
      value = null;
    }
  }
  fieldCache.set(cacheKey, { raw, value });
  return value;
}

export function writeField<T>(field: StorageField, profileId: string, value: T): boolean {
  try {
    localStorage.setItem(storageKeyFor(field, profileId), JSON.stringify(value));
    fieldCache.delete(`${profileId}|${field}`);
    window.dispatchEvent(new Event("cadru-storage"));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------- Backup ------------------------------- */

export interface BackupPayload {
  profiles: { id?: string; name: string; data: Partial<Record<StorageField, unknown>> }[];
}

export function createBackup(): BackupPayload {
  const registry = readProfiles();
  return {
    profiles: registry.profiles.map((p) => {
      const data: Partial<Record<StorageField, unknown>> = {};
      for (const field of STORAGE_FIELDS) {
        const value = readField(field, p.id);
        if (value !== null) data[field] = value;
      }
      return { id: p.id, name: p.name, data };
    }),
  };
}

export function validateBackup(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return "Backup invalid: format incorect.";
  const p = payload as BackupPayload;
  if (!Array.isArray(p.profiles)) return "Backup invalid: profiluri lipsă.";
  for (const entry of p.profiles) {
    if (!entry || typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 40) {
      return "Backup invalid: profil sau nume incorect.";
    }
    if (!entry.data || typeof entry.data !== "object" || Array.isArray(entry.data)) {
      return "Backup invalid: date profil incorecte.";
    }
    for (const field of Object.keys(entry.data)) {
      if (!STORAGE_FIELDS.includes(field as StorageField)) {
        return "Backup invalid: câmp sau valoare nepermisă.";
      }
    }
  }
  return null;
}

export function importBackup(payload: BackupPayload): string | null {
  const error = validateBackup(payload);
  if (error) return error;
  const registry = readProfiles();
  const created: ProfileEntry[] = [];
  for (const entry of payload.profiles) {
    let id = entry.id && /^(default|[a-f0-9-]{36})$/.test(entry.id) ? entry.id : crypto.randomUUID();
    if (registry.profiles.some((p) => p.id === id) && id === "default") {
      // datele profilului default se suprascriu intenționat la import explicit
    } else if (registry.profiles.some((p) => p.id === id)) {
      id = crypto.randomUUID();
    }
    const name = (entry.name + (created.length ? " · import" : "")).slice(0, 40);
    created.push({ id, name });
    for (const [field, value] of Object.entries(entry.data)) {
      writeField(field as StorageField, id, value);
    }
  }
  const merged: ProfileRegistry = {
    active: registry.active,
    profiles: [...registry.profiles, ...created.filter((c) => !registry.profiles.some((p) => p.id === c.id))].slice(0, 8),
  };
  const writeError = writeProfiles(merged);
  if (writeError) {
    return "Importul nu a putut fi salvat. Datele existente sunt păstrate.";
  }
  return null;
}

export function deleteProfile(profileId: string): string | null {
  if (profileId === "default") return "Profilul implicit nu poate fi șters.";
  const registry = readProfiles();
  if (!registry.profiles.some((p) => p.id === profileId)) return "Profil inexistent.";
  const next = writeProfiles({
    active: registry.active === profileId ? "default" : registry.active,
    profiles: registry.profiles.filter((p) => p.id !== profileId),
  });
  if (next) return next;
  for (const field of STORAGE_FIELDS) {
    try {
      localStorage.removeItem(storageKeyFor(field, profileId));
    } catch {
      // continuă
    }
  }
  fieldCache.clear();
  return null;
}

/* ------------------------- Istoric & progres ------------------------- */

export interface HistoryItem {
  item: { kind: "movie" | "tv"; id: number };
  season?: string;
  episode?: string;
  time: number;
  duration: number;
  updated: number;
  completed: boolean;
  provider?: string;
}

export function isValidItem(item: unknown): item is HistoryItem["item"] {
  return (
    !!item && typeof item === "object" &&
    Number.isInteger((item as HistoryItem["item"]).id) &&
    Number((item as HistoryItem["item"]).id) > 0 &&
    Number((item as HistoryItem["item"]).id) < 1e10 &&
    ["movie", "tv"].includes((item as HistoryItem["item"]).kind)
  );
}

export function historyKey(item: HistoryItem["item"], season?: string, episode?: string): string {
  return [item.kind, item.id, season || "", episode || ""].join(":");
}

export function normalizeHistory(raw: unknown): HistoryItem[] {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((h) => h && isValidItem((h as HistoryItem).item) && Number.isFinite((h as HistoryItem).time) && Number.isFinite((h as HistoryItem).duration) && Number.isFinite((h as HistoryItem).updated))
    .filter((h) => Number.isSafeInteger((h as HistoryItem).updated) && (h as HistoryItem).updated > 0 && (h as HistoryItem).updated <= 8640000000000000 && typeof (h as HistoryItem).completed === "boolean")
    .slice(0, 500) as HistoryItem[];
}

/* --------------------- Setările playerului (v2) --------------------- */

export interface PlayerSettings {
  quality: "auto" | string;
  language: "auto" | "off" | string;
  captionSize: 75 | 100 | 125 | 150 | 200;
  rate: 0.5 | 0.75 | 1 | 1.25 | 1.5 | 1.75 | 2;
  autoNext: boolean;
  embedOrder: string[];
  embedFailover: boolean;
  captionOffset: number;
  captionBackground: "dark" | "clear" | "solid";
  seekSeconds: 5 | 10 | 15 | 20 | 30 | 60;
  controls: string[];
  autoCaptions: boolean;
  captionGlow: boolean;
  captionFont: "clean" | "classic" | "rounded";
  captionColor: "white" | "yellow" | "cyan" | "magenta";
  captionPosition: "bottom" | "middle" | "top";
  autoPlay: boolean;
  loop: boolean;
  startMuted: boolean;
}

export const CONTROL_KEYS = [
  "rewind", "play", "forward", "volume", "time", "remote", "episodes", "next",
  "pip", "servers", "subtitles", "download", "settings", "fullscreen",
] as const;

export const CONTROL_LABELS: Record<string, string> = {
  rewind: "Înapoi",
  play: "Redare / pauză",
  forward: "Înainte",
  volume: "Volum",
  time: "Timp",
  remote: "Redare pe dispozitiv",
  episodes: "Episoade",
  next: "Episodul următor",
  pip: "Picture-in-Picture",
  servers: "Surse",
  subtitles: "Subtitrări",
  download: "Descarcă MP4",
  settings: "Setări",
  fullscreen: "Ecran complet",
};

export const CAPTION_FONTS: Record<string, string> = {
  clean: "system-ui",
  classic: "Arial",
  rounded: '"Trebuchet MS"',
};

export const SEEK_SECONDS = [5, 10, 15, 20, 30, 60] as const;

export function normalizePlayerSettings(raw: unknown): PlayerSettings {
  const base: PlayerSettings = {
    quality: "auto",
    language: "auto",
    captionSize: 100,
    rate: 1,
    autoNext: true,
    embedOrder: ["vidsrc", "autoembed", "vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"],
    embedFailover: true,
    captionOffset: 0,
    captionBackground: "dark",
    seekSeconds: 10,
    controls: [...CONTROL_KEYS],
    autoCaptions: true,
    captionGlow: true,
    captionFont: "clean",
    captionColor: "white",
    captionPosition: "bottom",
    autoPlay: true,
    loop: false,
    startMuted: false,
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const value = raw as Partial<PlayerSettings>;
  const merged: PlayerSettings = { ...base };
  if (typeof value.quality === "string" && /^(auto|[1-9]\d{2,3})$/.test(value.quality)) merged.quality = value.quality;
  if (typeof value.language === "string" && /^(auto|off|[a-z]{2,3}(?:-[a-z0-9]{2,8})*)$/.test(value.language)) merged.language = value.language;
  if (typeof value.captionSize === "number" && [75, 100, 125, 150, 200].includes(value.captionSize)) merged.captionSize = value.captionSize as PlayerSettings["captionSize"];
  if (typeof value.rate === "number" && [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(value.rate)) merged.rate = value.rate as PlayerSettings["rate"];
  if (typeof value.autoNext === "boolean") merged.autoNext = value.autoNext;
  if (Array.isArray(value.embedOrder) && value.embedOrder.length <= 10 && value.embedOrder.every((id) => typeof id === "string")) merged.embedOrder = value.embedOrder;
  if (typeof value.embedFailover === "boolean") merged.embedFailover = value.embedFailover;
  if (typeof value.captionOffset === "number" && Number.isFinite(value.captionOffset) && Math.abs(value.captionOffset) <= 600) merged.captionOffset = value.captionOffset;
  if (typeof value.captionBackground === "string" && ["dark", "clear", "solid"].includes(value.captionBackground)) merged.captionBackground = value.captionBackground as PlayerSettings["captionBackground"];
  if (typeof value.seekSeconds === "number" && (SEEK_SECONDS as readonly number[]).includes(value.seekSeconds)) merged.seekSeconds = value.seekSeconds as PlayerSettings["seekSeconds"];
  if (Array.isArray(value.controls) && value.controls.length <= CONTROL_KEYS.length && value.controls.every((c) => (CONTROL_KEYS as readonly string[]).includes(c))) merged.controls = value.controls;
  if (typeof value.autoCaptions === "boolean") merged.autoCaptions = value.autoCaptions;
  if (typeof value.captionGlow === "boolean") merged.captionGlow = value.captionGlow;
  if (typeof value.captionFont === "string" && Object.hasOwn(CAPTION_FONTS, value.captionFont)) merged.captionFont = value.captionFont as PlayerSettings["captionFont"];
  if (typeof value.captionColor === "string" && ["white", "yellow", "cyan", "magenta"].includes(value.captionColor)) merged.captionColor = value.captionColor as PlayerSettings["captionColor"];
  if (typeof value.captionPosition === "string" && ["bottom", "middle", "top"].includes(value.captionPosition)) merged.captionPosition = value.captionPosition as PlayerSettings["captionPosition"];
  if (typeof value.autoPlay === "boolean") merged.autoPlay = value.autoPlay;
  if (typeof value.loop === "boolean") merged.loop = value.loop;
  if (typeof value.startMuted === "boolean") merged.startMuted = value.startMuted;
  return merged;
}
