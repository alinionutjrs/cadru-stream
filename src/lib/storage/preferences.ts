/**
 * Preferințele utilizatorului (teme Apple-uită + comportament).
 * Temele originale CADRU se păstrează; compatibilitate în ambele direcții.
 */

export const THEMES: Record<string, [string, string, string]> = {
  default: ["#04120B", "#0E1A12", "#95FF50"],
  surface: ["#17191e", "#252830", "#b7c6df"],
  aero: ["#0d1827", "#182c41", "#8ad8f5"],
  blue: ["#0a1226", "#142347", "#91aaff"],
  teal: ["#081919", "#123031", "#71ddd0"],
  forest: ["#101a11", "#1c3020", "#a3db89"],
  mocha: ["#1a1310", "#32241d", "#ecbd9f"],
  red: ["#1e0d13", "#351924", "#ff98a6"],
  pink: ["#200f20", "#371e38", "#fc9de0"],
  dark: ["#101010", "#252525", "#c0c0c0"],
  amoled: ["#000000", "#101010", "#c5ceff"],
  netflix: ["#141414", "#181818", "#E50914"],
};

export interface Preferences {
  theme: string;
  customAccent: string | null;
  previewAutoplay: boolean;
  reduceMotion: boolean;
  tvMode: boolean;
  preferredServer: string;
  autoRoSubtitles: boolean;
  episodeViewStyle: "carrousel" | "grid";
  detailViewType: "page" | "modal";
  imageLogos: boolean;
  autoTrailers: boolean;
  spoilerFree: boolean;
  autoSkipIntro: boolean;
}

const PREFERENCE_THEMES = [...Object.keys(THEMES), "custom"];

export function normalizePreferences(raw: unknown): Preferences {
  const base: Preferences = {
    theme: "netflix",
    customAccent: null,
    previewAutoplay: true,
    reduceMotion: false,
    tvMode: false,
    preferredServer: "wing",
    autoRoSubtitles: true,
    episodeViewStyle: "carrousel",
    detailViewType: "page",
    imageLogos: false,
    autoTrailers: false,
    spoilerFree: false,
    autoSkipIntro: false,
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const value = raw as Partial<Preferences>;
  const merged = { ...base };
  if (typeof value.theme === "string" && PREFERENCE_THEMES.includes(value.theme)) merged.theme = value.theme;
  if (typeof value.customAccent === "string" && /^#[a-f\d]{6}$/i.test(value.customAccent)) merged.customAccent = value.customAccent;
  if (typeof value.previewAutoplay === "boolean") merged.previewAutoplay = value.previewAutoplay;
  if (typeof value.reduceMotion === "boolean") merged.reduceMotion = value.reduceMotion;
  if (typeof value.tvMode === "boolean") merged.tvMode = value.tvMode;
  if (typeof value.preferredServer === "string" && value.preferredServer) merged.preferredServer = value.preferredServer;
  if (typeof value.autoRoSubtitles === "boolean") merged.autoRoSubtitles = value.autoRoSubtitles;
  if (value.episodeViewStyle === "carrousel" || value.episodeViewStyle === "grid") merged.episodeViewStyle = value.episodeViewStyle;
  if (value.detailViewType === "page" || value.detailViewType === "modal") merged.detailViewType = value.detailViewType;
  if (typeof value.imageLogos === "boolean") merged.imageLogos = value.imageLogos;
  if (typeof value.autoTrailers === "boolean") merged.autoTrailers = value.autoTrailers;
  if (typeof value.spoilerFree === "boolean") merged.spoilerFree = value.spoilerFree;
  if (typeof value.autoSkipIntro === "boolean") merged.autoSkipIntro = value.autoSkipIntro;
  return merged;
}

export function applyTheme(prefs: Preferences): void {
  const theme = THEMES[prefs.theme] || THEMES.default;
  const [bg, surface, accent] = theme;
  document.documentElement.dataset.cjTheme = THEMES[prefs.theme] ? prefs.theme : "default";
  const root = document.documentElement.style;
  root.setProperty("--bg", bg);
  root.setProperty("--surface", surface);
  root.setProperty("--accent", prefs.customAccent || accent);
  // Layer-ul cinejoy consumă propriile variabile — temele trebuie să le și atingă:
  root.setProperty("--cj-bg", bg);
  root.setProperty("--cj-accent", prefs.customAccent || accent);
}
