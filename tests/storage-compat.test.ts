import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setupDomStubs } from "./helpers.dom.ts";
import {
  storageKeyFor, readProfiles, writeProfiles, readField, normalizeHistory,
  normalizePlayerSettings, isValidItem, historyKey, createBackup, validateBackup, importBackup,
} from "../src/lib/storage/profiles.ts";
import { normalizePreferences } from "../src/lib/storage/preferences.ts";
import { readOffsets, saveOffset, offsetKey } from "../src/lib/storage/sub-offsets.ts";

before(() => {
  setupDomStubs();
});

test("cheile de stocare respectă formatul original CADRU", () => {
  assert.equal(storageKeyFor("cadru-next.watchlist", "default"), "cadru-next.watchlist");
  assert.equal(storageKeyFor("cadru-next.history", "default"), "cadru-next.history");
  const uuid = "0d2b1e44-1a3b-4c5d-8e6f-9071a2b3c4d5";
  assert.equal(storageKeyFor("cadru-next.progress", uuid), `cadru.profile.${uuid}.cadru-next.progress`);
});

test("registry-ul de profiluri citim/scriem cu validare identică originalului", () => {
  assert.equal(readProfiles().active, "default");
  const error = writeProfiles({ active: "x", profiles: [{ id: "default", name: "P" }] });
  assert.ok(error, "profilul activ inexistent trebuie respins");
  assert.ok(!writeProfiles({ active: "default", profiles: [{ id: "default", name: "Profil" }] }));
  assert.equal(readProfiles().active, "default");
});

test("snapshot-urile de stocare sunt STABILE (referință identică între citiri) — prevenție React #185", () => {
  // browser curat: readProfiles() nu trebuie să creeze obiecte noi la fiecare apel
  const a = readProfiles();
  const b = readProfiles();
  assert.ok(a === b, "readProfiles() a returnat referințe diferite fără modificări");
  // după o scriere, snapshot-ul nou devine la rândul lui stabil
  assert.ok(!writeProfiles({ active: "default", profiles: [{ id: "default", name: "Profil" }] }));
  const c = readProfiles();
  assert.ok(c !== a, "după scriere trebuie să apară un snapshot nou");
  assert.ok(readProfiles() === c, "a doua citire după scriere nu e identică cu prima");
  // readField la fel pentru valori de obiect/array
  writeFieldDefault();
  const list1 = readFieldHistory();
  const list2 = readFieldHistory();
  assert.ok(list1 === list2, "readField() a returnat referințe diferite pentru același raw");
  localStorage.removeItem("cadru-next.history");
});

function writeFieldDefault(): void {
  localStorage.setItem("cadru-next.history", JSON.stringify([{ item: { kind: "movie", id: 550 }, time: 1, duration: 2, updated: Date.now(), completed: false }]));
}

function readFieldHistory(): unknown {
  return readField<unknown>("cadru-next.history", "default");
}

test("normalizarea istoricului acceptă formatul original și respinge date stricate", () => {
  const valid = {
    item: { kind: "movie", id: 550 },
    time: 1200,
    duration: 7200,
    updated: Date.now(),
    completed: false,
    provider: "wing",
  };
  const list = normalizeHistory([valid, { item: { kind: "movie", id: -1 }, time: 1, duration: 2, updated: 3, completed: true }]);
  assert.equal(list.length, 1);
  assert.ok(isValidItem({ kind: "tv", id: 1396 }));
  assert.ok(!isValidItem({ kind: "season", id: 2 }));
  assert.equal(historyKey({ kind: "tv", id: 1396 }, "2", "5"), "tv:1396:2:5");
});

test("normalizePlayerSettings păstrează câmpurile cunoscute și validează valorile", () => {
  const original = {
    quality: "1080",
    captionSize: 150,
    rate: 1.25,
    autoNext: true,
    embedOrder: ["vidsrc", "autoembed", "vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"],
    embedFailover: true,
    captionOffset: 2.5,
    captionBackground: "dark",
    seekSeconds: 10,
    controls: ["play", "fullscreen"],
    autoCaptions: false,
    captionGlow: true,
    captionFont: "clean",
    captionColor: "yellow",
    captionPosition: "bottom",
  };
  const merged = normalizePlayerSettings(original);
  assert.equal(merged.quality, "1080");
  assert.equal(merged.captionSize, 150);
  assert.equal(merged.rate, 1.25);
  assert.deepEqual(merged.embedOrder, original.embedOrder);
  assert.equal(merged.captionColor, "yellow");
  assert.equal(normalizePlayerSettings({ captionSize: 137 }).captionSize, 100); // valoare invalidă → default
  assert.equal(normalizePlayerSettings({ rate: 3 }).rate, 1);
  assert.equal(normalizePlayerSettings(null).embedOrder.length, 8);
  assert.equal(normalizePlayerSettings({ autoPlay: false }).autoPlay, false);
  assert.equal(normalizePlayerSettings({ loop: true }).loop, true);
  assert.equal(normalizePlayerSettings({ startMuted: true }).startMuted, true);
  assert.equal(normalizePlayerSettings(null).autoPlay, true);
  assert.equal(normalizePlayerSettings(null).loop, false);
  assert.equal(normalizePlayerSettings(null).startMuted, false);
  assert.equal(normalizePlayerSettings({ autoPlay: "da" }).autoPlay, true); // invalid → default
  // Preferințe site (meniu principal stil cinejoy.pk)
  const site = normalizePreferences({ episodeViewStyle: "grid", detailViewType: "modal", imageLogos: false, autoTrailers: true, spoilerFree: true, autoSkipIntro: true });
  assert.equal(site.episodeViewStyle, "grid");
  assert.equal(site.detailViewType, "modal");
  assert.equal(site.imageLogos, false);
  assert.equal(site.autoTrailers, true);
  assert.equal(site.spoilerFree, true);
  assert.equal(site.autoSkipIntro, true);
  const siteDefault = normalizePreferences(null);
  assert.equal(siteDefault.episodeViewStyle, "carrousel");
  assert.equal(siteDefault.detailViewType, "page");
  assert.equal(siteDefault.imageLogos, false); // fix bug: titlurile de pe postere rămân vizibile
  assert.equal(siteDefault.theme, "netflix"); // interfața Netflix implicită pentru vizitatori noi
  assert.equal(siteDefault.spoilerFree, false);
  assert.equal(normalizePreferences({ episodeViewStyle: "lista" }).episodeViewStyle, "carrousel"); // invalid → default
});

test("memoria de sincronizare nu reutilizează offseturi între versiuni diferite", () => {
  const keyA = offsetKey({ kind: "movie", id: "550", server: "wing", release: "The.Odyssey.2026.1080p.TELESYNC" });
  const keyB = offsetKey({ kind: "movie", id: "550", server: "vidsrc", release: "The.Odyssey.2026.1080p.BluRay" });
  saveOffset("default", keyA, { offset: -2.4, drift: 0, method: "reference", confidence: 0.8, updated: Date.now() });
  const map = readOffsets("default");
  assert.ok(map[keyA]);
  assert.ok(!map[keyB]);
  // offseturi absurde sunt filtrate la citire
  saveOffset("default", "x", { offset: 9999, drift: 0, method: "manual", confidence: 1, updated: Date.now() });
  assert.ok(!readOffsets("default").x);
});

test("backup: validare și import fără pierdere de date", () => {
  saveOffset("default", "k", { offset: 1, drift: 0, method: "manual", confidence: 1, updated: Date.now() });
  const backup = createBackup();
  assert.ok(backup.profiles.some((p) => p.id === "default"));
  assert.ok(!validateBackup(backup));
  assert.ok(validateBackup({ profiles: [{ name: "", data: {} }] }));
  assert.ok(validateBackup({ profiles: [{ name: "X", data: { "camp-strain": 1 } }] }));
  const result = importBackup({ profiles: [{ name: "Invitat", data: { "cadru-next.tv-mode": true } }] });
  assert.equal(result, null);
  const registry = JSON.parse(localStorage.getItem("cadru.profiles.v1") || "{}");
  assert.ok(registry.profiles.some((p) => p.name.includes("Invitat")));
});
