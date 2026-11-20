"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  readProfiles, writeProfiles, readField, writeField,
  type ProfileRegistry, type StorageField,
} from "./profiles";

function subscribe(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener("cadru-storage", callback);
  window.addEventListener("cadru-profile", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("cadru-storage", callback);
    window.removeEventListener("cadru-profile", callback);
  };
}

const emptyProfiles: ProfileRegistry = { active: "default", profiles: [{ id: "default", name: "Profil" }] };

export function useProfiles(): ProfileRegistry {
  return useSyncExternalStore(
    subscribe,
    () => readProfiles(),
    () => emptyProfiles
  );
}

export function useActiveProfile(): ProfileRegistry & { setProfile: (id: string) => void; addProfile: (name: string) => string | null; removeProfile: (id: string) => string | null; renameProfile: (id: string, name: string) => string | null } {
  const registry = useProfiles();
  const setProfile = useCallback((id: string) => {
    writeProfiles({ ...readProfiles(), active: id });
  }, []);
  const addProfile = useCallback((name: string) => {
    const current = readProfiles();
    if (current.profiles.length >= 8) return "Maximum 8 profiluri.";
    const clean = name.trim().slice(0, 40);
    if (!clean) return "Nume invalid.";
    const id = crypto.randomUUID();
    return writeProfiles({ active: current.active, profiles: [...current.profiles, { id, name: clean }] });
  }, []);
  const removeProfile = useCallback((id: string) => {
    const current = readProfiles();
    if (current.profiles.length <= 1) return "Trebuie să existe cel puțin un profil.";
    if (id === "default") return "Profilul implicit nu poate fi șters.";
    return writeProfiles({
      active: current.active === id ? "default" : current.active,
      profiles: current.profiles.filter((p) => p.id !== id),
    });
  }, []);
  const renameProfile = useCallback((id: string, name: string) => {
    const current = readProfiles();
    const clean = name.trim().slice(0, 40);
    if (!clean) return "Nume invalid.";
    return writeProfiles({
      active: current.active,
      profiles: current.profiles.map((p) => (p.id === id ? { ...p, name: clean } : p)),
    });
  }, []);
  return { ...registry, setProfile, addProfile, removeProfile, renameProfile };
}

export function useStorageField<T>(field: StorageField): [T | null, (value: T) => boolean] {
  const registry = useProfiles();
  const active = registry.active;
  const read = useCallback((): T | null => readField<T>(field, active), [field, active]);
  const value = useSyncExternalStore(subscribe, read, () => null);
  const write = useCallback(
    (next: T) => {
      return writeField(field, active, next);
    },
    [field, active]
  );
  return [value as T | null, write];
}
