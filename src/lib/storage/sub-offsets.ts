/**
 * Memoria de sincronizare: offseturile calculate (Sync to Audio / manual)
 * se salvează PER identificator media + episod + server + release + subtitrare.
 * Nu se reutilizează automat între versiuni media incompatibile — cheia include
 * release-ul subtitrării și serverul.
 */

import { readField, writeField, type StorageField } from "./profiles";

const FIELD: StorageField = "cadru-next.sub-offsets";

export interface SubOffsetRecord {
  offset: number;
  drift: number;
  method: "reference" | "audio" | "manual";
  confidence: number;
  updated: number;
}

export type SubOffsetMap = Record<string, SubOffsetRecord>;

export function offsetKey(parts: {
  kind: string;
  id: string;
  season?: string;
  episode?: string;
  server: string;
  release: string;
}): string {
  return [parts.kind, parts.id, parts.season || "", parts.episode || "", parts.server, parts.release.slice(0, 60)].join("|");
}

export function readOffsets(profileId: string): SubOffsetMap {
  const raw = readField<SubOffsetMap>(FIELD, profileId);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: SubOffsetMap = {};
  for (const [key, record] of Object.entries(raw)) {
    if (
      record &&
      typeof record.offset === "number" && Number.isFinite(record.offset) && Math.abs(record.offset) <= 600 &&
      typeof record.drift === "number" && Number.isFinite(record.drift) &&
      ["reference", "audio", "manual"].includes(record.method) &&
      Number.isSafeInteger(record.updated)
    ) {
      out[key] = record;
    }
  }
  return out;
}

export function saveOffset(profileId: string, key: string, record: SubOffsetRecord): boolean {
  const map = readOffsets(profileId);
  map[key] = record;
  // păstrează cele mai recente 200 înregistrări
  const entries = Object.entries(map).sort((a, b) => b[1].updated - a[1].updated).slice(0, 200);
  return writeField(FIELD, profileId, Object.fromEntries(entries));
}

export function clearOffset(profileId: string, key: string): boolean {
  const map = readOffsets(profileId);
  if (!(key in map)) return true;
  delete map[key];
  return writeField(FIELD, profileId, map);
}

/** Caută un offset salvat pentru cheia exactă (fără reutilizare între versiuni). */
export function findExactOffset(map: SubOffsetMap, key: string): SubOffsetRecord | null {
  return map[key] ?? null;
}
