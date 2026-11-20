/**
 * SubtitleSyncEngine — sincronizare automată reală, în două strategii:
 *
 *  1. „reference" — aliniere textuală între subtitrarea activă și o referință
 *     verificată sincronă cu video-ul (de ex. subtitrările integrate în streamul
 *     HLS sau o subtitrare EN pentru același release). Estimează offset constant
 *     + drift linear prin Theil–Sen pe match-uri robuste.
 *  2. „audio" — corelație încrucișată între enveloapa VAD (voice activity,
 *     Web Audio) și curba de vorbire a subtitrării, pentru cazurile fără referință.
 *
 * Semnificația offsetului: cantitatea care SE ADAUGĂ la timpii subtitrării.
 *   offset > 0 → subtitrarea era PREA DEVREME („înainte”) → se întârzie.
 *   offset < 0 → subtitrarea era PREA TÂRZIU („în urmă”) → se grăbește.
 */

import type { SubtitleCue } from "./subtitle-file";

export interface AlignResult {
  method: "reference" | "audio" | "unavailable";
  offsetSeconds: number;
  driftPerHour: number;
  confidence: number;
  matched: number;
  detail?: string;
}

const MAX_OFFSET = 120;
const MIN_SCORE = 0.45;

function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ăâîșțéáíóúüöß ]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeForMatch(text: string): string {
  // Diacriticele RO se pliază la litere ASCII pentru potrivire între versiuni.
  return fold(
    text
      .replace(/[\u2603-\u27BF]/g, "") // simboluri
      .replace(/♪|♫|♬|\[|\{|\(|♪/g, " ") // note muzicale / indicații
  );
}

function tokenCounts(normalized: string): Map<string, number> {
  const counts = new Map<string, number>();
  if (!normalized) return counts;
  for (const token of normalized.split(" ")) {
    if (token.length < 2) continue;
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  return counts;
}

function similarity(a: Map<string, number>, b: Map<string, number>): number {
  let intersection = 0;
  let total = 0;
  for (const [, n] of a) total += n;
  for (const [token, n] of b) {
    const other = a.get(token);
    if (other) intersection += Math.min(other, n);
    total += n;
  }
  return total === 0 ? 0 : (2 * intersection) / total; // Dice
}

interface Match { active: SubtitleCue; ref: SubtitleCue; score: number }

function median(values: number[]): number {
  if (!values.length) return NaN;
  const sorted = [...values].sort((x, y) => x - y);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function medianAbsoluteDeviation(values: number[], med: number): number {
  return median(values.map((v) => Math.abs(v - med)));
}

/** Strategia 1: aliniere textuală subtitrare activă ↔ referință sincronă. */
export function alignWithReference(active: SubtitleCue[], reference: SubtitleCue[]): AlignResult {
  const matches: Match[] = [];
  const refTokens: Map<number, Map<string, number>> = new Map();
  for (let i = 0; i < reference.length; i++) {
    refTokens.set(i, tokenCounts(normalizeForMatch(reference[i].text)));
  }

  for (const cue of active) {
    const actTokens = tokenCounts(normalizeForMatch(cue.text));
    if ([...actTokens.keys()].length < 2) continue;
    let bestScore = 0;
    let bestIdx = -1;
    for (let i = 0; i < reference.length; i++) {
      const ref = reference[i];
      if (Math.abs(ref.start - cue.start) > MAX_OFFSET) continue;
      const score = similarity(actTokens, refTokens.get(i) as Map<string, number>);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestScore >= MIN_SCORE) {
      matches.push({ active: cue, ref: reference[bestIdx], score: bestScore });
    }
  }

  if (matches.length < 3) {
    return {
      method: "unavailable",
      offsetSeconds: 0,
      driftPerHour: 0,
      confidence: 0,
      matched: matches.length,
      detail: "Nu există suficiente potriviri între subtitrare și referință.",
    };
  }

  // Offset-uri candidate, ponderate cu scorul și lungimea replicii.
  const weighted = matches.map((m) => {
    const weight = m.score * Math.max(1, m.active.text.length);
    return { delta: m.ref.start - m.active.start, weight, time: m.active.start };
  });
  const deltas = weighted.map((w) => w.delta);
  const med = median(deltas);
  const mad = medianAbsoluteDeviation(deltas, med);
  const inlierTolerance = Math.max(1.0, 3 * mad);
  const inliers = weighted.filter((w) => Math.abs(w.delta - med) <= inlierTolerance);

  // Drift (Theil–Sen) pe inlieri, dacă acoperă o fereastră de timp suficientă.
  let driftPerHour = 0;
  const timeSpan = Math.max(...inliers.map((w) => w.time)) - Math.min(...inliers.map((w) => w.time));
  if (inliers.length >= 8 && timeSpan > 300) {
    const slopes: number[] = [];
    for (let i = 0; i < inliers.length; i++) {
      for (let j = i + 1; j < inliers.length; j++) {
        const dt = inliers[j].time - inliers[i].time;
        if (dt >= 60) slopes.push((inliers[j].delta - inliers[i].delta) / (dt / 3600));
      }
    }
    if (slopes.length) {
      const candidate = median(slopes);
      // Aplicăm driftul doar dacă corecția totală e semnificativă.
      if (Math.abs(candidate * (timeSpan / 3600)) >= 0.4) driftPerHour = candidate;
    }
  }

  const corrected = inliers.map((w) => w.delta - driftPerHour * (w.time / 3600));
  let totalWeight = 0;
  let acc = 0;
  for (const w of inliers) {
    const weight = w.weight;
    acc += (w.delta - driftPerHour * (w.time / 3600)) * weight;
    totalWeight += weight;
  }
  const offset = Math.round((acc / totalWeight) * 100) / 100;

  const meanScore = matches.reduce((s, m) => s + m.score, 0) / matches.length;
  const inlierRatio = inliers.length / matches.length;
  const confidence = Math.round(meanScore * inlierRatio * 100) / 100;

  if (Math.abs(offset) < 0.05 && driftPerHour === 0) {
    return {
      method: "reference",
      offsetSeconds: 0,
      driftPerHour: 0,
      confidence,
      matched: inliers.length,
      detail: "Subtitrarea pare deja sincronizată cu această versiune.",
    };
  }

  return {
    method: "reference",
    offsetSeconds: offset,
    driftPerHour,
    confidence,
    matched: inliers.length,
  };
}

/** Strategia 2: corelație VAD ↔ curba de replici. Semnul respectă convenția de mai sus. */
export function alignWithVadEnvelope(
  envelope: Float32Array, // RMS la fiecare hopEnvelopeMs, valori ≥ 0
  hopEnvelopeMs: number,
  cues: SubtitleCue[],
  windowSeconds: number,
  maxLagSeconds = 60
): AlignResult {
  if (envelope.length < 50 || !cues.length) {
    return { method: "unavailable", offsetSeconds: 0, driftPerHour: 0, confidence: 0, matched: 0 };
  }
  const hopSec = hopEnvelopeMs / 1000;
  const n = Math.min(envelope.length, Math.floor(windowSeconds / hopSec));

  // Curba de vorbire a subtitrării: pondere pe lungimea replicii, netezită.
  const speech = new Float32Array(n);
  for (const cue of cues) {
    const len = Math.min(cue.text.length, 120) / 60;
    const s0 = Math.max(0, Math.floor(cue.start / hopSec));
    const s1 = Math.min(n - 1, Math.floor(cue.end / hopSec));
    for (let i = s0; i <= s1; i++) speech[i] = Math.max(speech[i], len);
  }
  smooth(speech, Math.round(0.4 / hopSec));

  const audio = envelope.slice(0, n);
  smooth(audio, Math.round(0.4 / hopSec));
  const audioStd = std(audio);
  if (audioStd < 1e-6) {
    return { method: "unavailable", offsetSeconds: 0, driftPerHour: 0, confidence: 0, matched: 0, detail: "Semnal audio insuficient." };
  }

  const maxLag = Math.floor(maxLagSeconds / hopSec);
  let bestLag = 0;
  let bestScore = -Infinity;
  let zeroScore = 0;
  // offset>0 ⇒ subtitrarea se întârzie ⇒ comparăm audio(t) cu speech(t - offset).
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let acc = 0;
    let count = 0;
    for (let t = 0; t < n; t++) {
      const s = t - lag;
      if (s < 0 || s >= n) continue;
      acc += audio[t] * speech[s];
      count++;
    }
    const score = acc / count;
    if (lag === 0) zeroScore = score;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  // Raffinare ±1 hop în jurul maximului (interpolare parabolică simplă).
  const offsetSeconds = Math.round(bestLag * hopSec * 10) / 10;
  const confidence = Math.min(1, Math.max(0, (bestScore - zeroScore) / (std(speech) * audioStd || 1)));
  if (Math.abs(offsetSeconds) < 0.1) {
    return { method: "audio", offsetSeconds: 0, driftPerHour: 0, confidence, matched: n, detail: "Subtitrarea pare deja sincronizată." };
  }
  return { method: "audio", offsetSeconds, driftPerHour: 0, confidence, matched: n };
}

function smooth(arr: Float32Array, radius: number): void {
  if (radius <= 0) return;
  const copy = arr.slice();
  for (let i = 0; i < arr.length; i++) {
    let acc = 0;
    let count = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(arr.length - 1, i + radius); j++) {
      acc += copy[j];
      count++;
    }
    arr[i] = acc / count;
  }
}

function std(arr: Float32Array): number {
  let mean = 0;
  for (const v of arr) mean += v;
  mean /= arr.length;
  let variance = 0;
  for (const v of arr) variance += (v - mean) * (v - mean);
  return Math.sqrt(variance / arr.length);
}

/** Mesaje în română cu decalajul și corecția, conform convenției din interfață. */
export function describeCorrection(result: { method: string; offsetSeconds: number; driftPerHour: number }): { diagnosis: string; correction: string } {
  const ro = (n: number) => n.toLocaleString("ro-RO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (result.offsetSeconds === 0 && result.driftPerHour === 0) {
    return { diagnosis: "Subtitrarea este sincronizată cu această versiune.", correction: "Fără corecție." };
  }
  const abs = Math.abs(result.offsetSeconds);
  const direction = result.offsetSeconds > 0 ? "înainte" : "în urmă";
  const sign = result.offsetSeconds > 0 ? "+" : "−";
  const diagnosis = `Subtitrarea era cu ${ro(abs)} secunde ${direction}.`;
  const correction = `Corecție aplicată: ${sign}${ro(abs)} s.`;
  return { diagnosis, correction };
}
