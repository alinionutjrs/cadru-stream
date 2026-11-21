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

/** Nume afișabile + drapele pentru limbile subtitrărilor (stil cinejoy). */
export const LANG_NAMES: Record<string, string> = {
  ro: "Română", en: "Engleză", it: "Italiană", es: "Spaniolă", fr: "Franceză",
  de: "Germană", tr: "Turcă", ru: "Rusă", hu: "Maghiară", pt: "Portugheză",
  nl: "Olandeză", pl: "Poloneză", ja: "Japoneză", ko: "Coreeană", zh: "Chineză",
  ar: "Arabă", bg: "Bulgară", cs: "Cehă", el: "Greacă", he: "Ebraică", hr: "Croată",
  da: "Daneză", fi: "Finlandeză", sv: "Suedeză", uk: "Ucraineană", vi: "Vietnameză",
  sq: "Albaneză", fa: "Persană", id: "Indoneziană", sr: "Sârbă", sk: "Slovacă",
  et: "Estonă", mk: "Macedoneană", ms: "Malay", bn: "Bengală", th: "Tailandeză",
  no: "Norvegiană", sl: "Slovenă", lt: "Lituaniană", lv: "Letonă", ka: "Georgiană",
  hy: "Armeană", hi: "Hindi", ta: "Tamilă", te: "Telugu", ur: "Urdu",
};

export const LANG_FLAGS: Record<string, string> = {
  ro: "🇷🇴", en: "🇬🇧", it: "🇮🇹", es: "🇪🇸", fr: "🇫🇷", de: "🇩🇪", tr: "🇹🇷",
  ru: "🇷🇺", hu: "🇭🇺", pt: "🇵🇹", nl: "🇳🇱", pl: "🇵🇱", ja: "🇯🇵", ko: "🇰🇷",
  zh: "🇨🇳", ar: "🇸🇦", bg: "🇧🇬", cs: "🇨🇿", el: "🇬🇷", he: "🇮🇱", hr: "🇭🇷",
  da: "🇩🇰", fi: "🇫🇮", sv: "🇸🇪", uk: "🇺🇦", vi: "🇻🇳", sq: "🇦🇱", fa: "🇮🇷",
  id: "🇮🇩", sr: "🇷🇸", sk: "🇸🇰", et: "🇪🇪", mk: "🇲🇰", ms: "🇲🇾", bn: "🇧🇩",
  th: "🇹🇭", no: "🇳🇴", sl: "🇸🇮", lt: "🇱🇹", lv: "🇱🇻", ka: "🇬🇪", hy: "🇦🇲",
  hi: "🇮🇳", ta: "🇱🇰", te: "🇮🇳", ur: "🇵🇰",
};

export function langFlag(lang: string): string {
  return LANG_FLAGS[lang.split("-")[0]] || "🌐";
}

export function langName(lang: string): string {
  return LANG_NAMES[lang.split("-")[0]] || lang;
}
