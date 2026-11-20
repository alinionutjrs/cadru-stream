/**
 * Convertoare sigure de formate pentru subtitrări: SRT → WebVTT, decodare
 * charset, validare. Diacriticele românești sunt păstrate (UTF-8).
 */

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

function parseTimestamp(stamp: string): number {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(stamp.trim());
  if (!m) return NaN;
  const [, h, min, s, ms] = m;
  return (
    (h ? Number(h) * 3600 : 0) + Number(min) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1000
  );
}

function decodeEntities(text: string): string {
  const entities: Record<string, string> = {
    "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ",
  };
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (m) => entities[m] ?? m);
}

/** Normalizează textul unui cue: elimină taguri HTML și poziționări SRT. */
export function cleanCueText(text: string): string {
  return decodeEntities(
    text
      .replace(/\{\\?[^}]*\}/g, "") // {\an8} și altele
      .replace(/<\/?[a-zA-Z][^>]*>/g, "") // taguri HTML
      .replace(/^[ \t\u200b]+/gm, "")
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Conversie SRT/CSV → WebVTT cu validare strictă. */
export function srtToVtt(input: string): string {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trimStart();
  if (/^WEBVTT([ \t\n]|$)/.test(text)) {
    return text.endsWith("\n") ? text : text + "\n";
  }
  const blockRe = /(\d{1,3}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,3}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})/g;
  if (!blockRe.test(text)) throw new Error("Subtitrare invalidă");
  blockRe.lastIndex = 0;

  const blocks = text.split(/\n{2,}/);
  const out: string[] = ["WEBVTT", ""];
  for (const block of blocks) {
    const lines = block.split("\n").filter((l, i, arr) => !(i === 0 && /^\d+$/.test(l.trim()) && arr.length > 1));
    const timeIdx = lines.findIndex((l) => /-->/.test(l));
    if (timeIdx === -1) continue;
    const [rawStart, rawEnd] = lines[timeIdx].split("-->").map((s) => s.trim().split(" ")[0]);
    const start = parseTimestamp(rawStart);
    const end = parseTimestamp(rawEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const body = cleanCueText(lines.slice(timeIdx + 1).join("\n"));
    if (!body) continue;
    out.push(formatVttTimestamp(start) + " --> " + formatVttTimestamp(end), body, "");
  }
  if (out.length <= 2) throw new Error("Subtitrare invalidă");
  return out.join("\n");
}

export function formatVttTimestamp(seconds: number): string {
  const s = Math.max(0, seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

/** Parsează VTT/SRT în cue-uri normalizate (pentru overlay și sincronizare). */
export function parseCues(vttOrSrt: string): SubtitleCue[] {
  let text: string;
  try {
    text = srtToVtt(vttOrSrt);
  } catch {
    return [];
  }
  const cues: SubtitleCue[] = [];
  const blocks = text.split(/\n{2,}/);
  for (const block of blocks) {
    if (/^WEBVTT/.test(block)) continue;
    const lines = block.split("\n");
    const timeIdx = lines.findIndex((l) => /-->/.test(l));
    if (timeIdx === -1) continue;
    const m = /(\d{1,3}:\d{2}:\d{2}\.\d{1,3}|\d{1,2}:\d{2}\.\d{1,3})\s*-->\s*(\d{1,3}:\d{2}:\d{2}\.\d{1,3}|\d{1,2}:\d{2}\.\d{1,3})/.exec(
      lines[timeIdx]
    );
    if (!m) continue;
    const start = parseTimestamp(m[1]);
    const end = parseTimestamp(m[2]);
    const body = cleanCueText(lines.slice(timeIdx + 1).join("\n"));
    if (!body || !Number.isFinite(start) || !Number.isFinite(end)) continue;
    cues.push({ start, end, text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** Aplică offset (și drift linear) pe cue-uri — pentru Sync to Audio. */
export function applyOffsetToVtt(vtt: string, offsetSeconds: number, driftPerHour = 0): string {
  const cues = parseCues(vtt);
  if (!cues.length) return vtt;
  const out: string[] = ["WEBVTT", ""];
  for (const cue of cues) {
    const drift = (driftPerHour * cue.start) / 3600;
    const start = Math.max(0, cue.start + offsetSeconds + drift);
    const end = Math.max(start + 0.2, cue.end + offsetSeconds + drift);
    out.push(formatVttTimestamp(start) + " --> " + formatVttTimestamp(end), cue.text, "");
  }
  return out.join("\n");
}
