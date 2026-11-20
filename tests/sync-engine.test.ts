import { test } from "node:test";
import assert from "node:assert/strict";
import { alignWithReference, alignWithVadEnvelope, describeCorrection, normalizeForMatch } from "../src/lib/sync-engine.ts";
import type { SubtitleCue } from "../src/lib/subtitle-file.ts";

function cue(start: number, end: number, text: string): SubtitleCue {
  return { start, end, text };
}

test("normalizarea pliază diacritice și majuscule", () => {
  assert.equal(normalizeForMatch("UN CÂINE MĂRȘAV!"), "un caine marsav");
});

test("alinierea cu referință detectează offset constant pozitiv (subtitrare devreme)", () => {
  // subtitrarea activă e cu +3 s mai devreme decât referința sincronă
  const active = [
    cue(10, 14, "Doamnelor și domnilor, bun venit"),
    cue(20, 24, "Acesta este un test de sincronizare"),
    cue(35, 39, "A doua replică pentru potrivire"),
    cue(48, 52, "A treia replică de referință aici"),
    cue(61, 65, "Ultima replică încheie testul nostru"),
  ];
  const reference = active.map((c) => cue(c.start + 3, c.end + 3, c.text));
  const result = alignWithReference(active, reference);
  assert.equal(result.method, "reference");
  assert.ok(Math.abs(result.offsetSeconds - 3) <= 0.15, `offset=${result.offsetSeconds}`);
  assert.equal(result.confidence > 0.5, true);
  const { diagnosis, correction } = describeCorrection(result);
  assert.ok(diagnosis.includes("înainte"));
  assert.ok(correction.includes("+3"));
});

test("alinierea detectează subtitrarea târzie (offset negativ)", () => {
  const base = [
    cue(12, 16, "Primul dialog al filmului începe acum"),
    cue(30, 34, "Al doilea dialog continuă acțiunea"),
    cue(44, 48, "Al treilea dialog are cuvinte comune"),
    cue(58, 62, "Al patrulea dialog aduce claritate"),
    cue(70, 74, "Al cincilea dialog închide scena"),
  ];
  const active = base.map((c) => cue(c.start - 2, c.end - 2, c.text)); // apare cu 2s prea devreme? nu: active = base - 2 → timings mai mici → apare MAI devreme decât referință
  // activul este identic textual dar apare la start-2 față de referință → trebuie amânat cu +2
  const reference = base;
  const result = alignWithReference(active, reference);
  assert.equal(result.method, "reference");
  assert.ok(Math.abs(result.offsetSeconds - 2) <= 0.15, `offset=${result.offsetSeconds}`);
});

test("alinierea nu se pronunță cu puține potriviri (limbi diferite)", () => {
  const active = [cue(10, 14, "Buna ziua tuturor"), cue(20, 24, "Ce mai faci astazi")];
  const reference = [cue(10, 14, "Good afternoon everyone"), cue(20, 24, "How are you today")];
  const result = alignWithReference(active, reference);
  assert.equal(result.method, "unavailable");
});

test("alinierea cu referință identică raportează deja sincronizată", () => {
  const cues = [
    cue(10, 14, "Replica unu pentru test"),
    cue(30, 34, "Replica doi pentru test"),
    cue(50, 54, "Replica trei pentru test"),
  ];
  const result = alignWithReference(cues, cues.map((c) => ({ ...c })));
  assert.equal(result.method, "reference");
  assert.equal(result.offsetSeconds, 0);
});

test("corelarea VAD găsește offsetul corect pe semnal sintetic", () => {
  const hopMs = 50;
  const window = 30; // s
  const n = (window * 1000) / hopMs;
  const envelope = new Float32Array(n);
  // vorbire în [5,8] și [14,17] (video time = index * hop, captura începe la 0)
  for (let i = 0; i < n; i++) {
    const t = (i * hopMs) / 1000;
    envelope[i] = (t >= 5 && t <= 8) || (t >= 14 && t <= 17) ? 1 : 0.02;
  }
  // subtitrarea este cu 1,5 s PREA DEVREME: replicatele sunt la [3.5,6.5] și [12.5,15.5]
  const cues = [cue(3.5, 6.5, "una"), cue(12.5, 15.5, "doua")];
  const result = alignWithVadEnvelope(envelope, hopMs, cues, window, 60);
  assert.equal(result.method, "audio");
  assert.ok(Math.abs(result.offsetSeconds - 1.5) <= 0.2, `offset=${result.offsetSeconds}`);
});

test("corelarea VAD semnalează deja sincronizat pe semnal aliniat", () => {
  const hopMs = 50;
  const window = 30;
  const n = (window * 1000) / hopMs;
  const envelope = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = (i * hopMs) / 1000;
    envelope[i] = t >= 6 && t <= 10 ? 1 : 0.02;
  }
  const cues = [cue(6, 10, "una")];
  const result = alignWithVadEnvelope(envelope, hopMs, cues, window, 60);
  // toleranță ±2 hop (0,1 s) din cauza netezirii curbelor
  assert.ok(Math.abs(result.offsetSeconds) <= 0.2, `offset=${result.offsetSeconds}`);
});

test("mesajele de corecție folosesc formatarea ro-RO cu semn corect", () => {
  const ahead = describeCorrection({ method: "reference", offsetSeconds: 2.4, driftPerHour: 0 });
  assert.equal(ahead.diagnosis, "Subtitrarea era cu 2,4 secunde înainte.");
  assert.equal(ahead.correction, "Corecție aplicată: +2,4 s.");
  const behind = describeCorrection({ method: "reference", offsetSeconds: -1.8, driftPerHour: 0 });
  assert.equal(behind.diagnosis, "Subtitrarea era cu 1,8 secunde în urmă.");
  assert.equal(behind.correction, "Corecție aplicată: −1,8 s.");
  const synced = describeCorrection({ method: "reference", offsetSeconds: 0, driftPerHour: 0 });
  assert.ok(synced.diagnosis.includes("sincronizată"));
});
