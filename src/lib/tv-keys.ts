/**
 * Normalizarea tastelor telecomenzii pentru sistemele de operare TV:
 * LG webOS, Samsung Tizen, Android TV/Google TV, Amazon Fire TV, Apple TV.
 * Telecomenzile emit keyCode-uri proprii (și adesea event.key nedefinit) —
 * mapăm totul la acțiuni comune. Funcție pură, testabilă.
 */

export type TvKey = "play" | "pause" | "stop" | "ff" | "rew" | "back" | null;

/** keyCode-urile virtuale ale telecomenzilor TV. */
const CODE_TO_KEY: Record<number, Exclude<TvKey, null>> = {
  415: "play", // LG webOS + Tizen — Play
  10252: "play", // Tizen (telecomenzi noi) — Play/Pause
  19: "pause", // Tizen — Pause
  413: "stop", // LG webOS + Tizen — Stop
  412: "rew", // LG webOS + Tizen — Rewind
  417: "ff", // LG webOS + Tizen — Fast-forward
  461: "back", // LG webOS — Back
  10009: "back", // Samsung Tizen — Return/Back
};

/** Numele standard ale tastelor media (browsere moderne TV + desktop). */
const NAME_TO_KEY: Record<string, Exclude<TvKey, null>> = {
  mediaplaypause: "play",
  mediaplay: "play",
  mediapause: "pause",
  mediastop: "stop",
  mediafastforward: "ff",
  mediatrackprevious: "rew",
  mediatracknext: "ff",
  goback: "back",
  browserback: "back",
  backspace: "back",
};

export interface KeyEventLike {
  key: string;
  keyCode?: number;
}

export function normalizeTvKey(event: KeyEventLike): TvKey {
  const byCode = typeof event.keyCode === "number" ? CODE_TO_KEY[event.keyCode] : undefined;
  if (byCode) return byCode;
  const name = (event.key || "").toLowerCase();
  return NAME_TO_KEY[name] ?? null;
}

/** Eticheta platformei TV detectate după user-agent („" dacă nu e TV). */
export function tvPlatformLabel(ua: string): string {
  if (/Web0S|WebOS/i.test(ua)) return "LG webOS";
  if (/Tizen/i.test(ua)) return "Samsung Tizen";
  if (/AFT/i.test(ua)) return "Amazon Fire TV";
  if (/GoogleTV|CrKey/i.test(ua)) return "Android TV / Google TV";
  if (/AppleTV/i.test(ua)) return "Apple TV";
  if (/Smart-TV|SmartTV|NetCast|HbbTV|Viera|BRAVIA/i.test(ua)) return "Smart TV";
  return "";
}
