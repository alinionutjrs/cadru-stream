/**
 * Meta-pură pentru subtitrări — sigură pentru bundle-ul client (fără node:crypto).
 * Folosită de CinemaPlayer pentru „RO obligatoriu din surse diferite” și de teste.
 */

export interface CaptionLike {
  url: string;
  lang: string;
  label: string;
  provider?: string;
  release?: string;
  hi?: boolean;
  fps?: number | null;
}

/** Deduplicare pură: o versiune = limbă + release; se preferă intrările HI/FPS la release identic. */
export function dedupeCaptions<T extends CaptionLike>(captions: T[]): T[] {
  const map = new Map<string, T>();
  for (const c of captions) {
    const key = `${c.lang}:${c.release || c.url}`;
    const prev = map.get(key);
    if (!prev || (c.hi && !prev.hi) || (c.fps && !prev.fps)) map.set(key, c);
  }
  return [...map.values()];
}

/** Alegerea obligatorie: prima subtitrare română (indiferent de sursă), altfel engleză, altfel prima. */
export function pickMandatoryCaption<T extends CaptionLike>(captions: T[]): T | null {
  if (!captions.length) return null;
  return captions.find((c) => c.lang === "ro") || captions.find((c) => c.lang === "en") || captions[0] || null;
}

/** Numele surselor distincte (sufixul „· Sursă” din etichetă) pentru subtitrările românești. */
export function roSourceNames(captions: CaptionLike[]): string[] {
  const names = new Set<string>();
  for (const c of captions) {
    if (c.lang !== "ro") continue;
    const parts = c.label.split("·");
    names.add((parts[parts.length - 1] || "necunoscută").trim());
  }
  return [...names];
}
