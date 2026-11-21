/**
 * TVNavigationController — navigare D-pad pentru Smart TV (Tizen, webOS,
 * Android TV/Google TV, tvOS prin AirPlay, browsere TV bazate pe Chromium).
 * Navigare spațială între elementele [data-tv-focus], inel de focus vizibil,
 * suport pentru tastele telecomenzilor reale.
 */

import { normalizeTvKey } from "./tv-keys";

export function detectTvEnvironment(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const tvSignals = [
    /SMART-TV|SmartTV|Tizen|Web0S|WebOS|NetCast|HbbTV|Viera|BRAVIA|AFT|GoogleTV|CrKey|AppleTV/i,
  ];
  const noHover = typeof window !== "undefined" && window.matchMedia("(hover: none) and (pointer: coarse)").matches && window.innerWidth >= 900;
  return tvSignals.some((re) => re.test(ua)) || noHover;
}

const SPATIAL_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " ", "Backspace", "Escape", "GoBack", "BrowserBack"]);

function focusables(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("[data-tv-focus]:not([disabled]):not([aria-hidden='true'])")].filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

function rectOf(el: HTMLElement): DOMRect {
  return el.getBoundingClientRect();
}

function distance(a: DOMRect, b: DOMRect): number {
  const dx = Math.max(0, Math.max(a.left - b.right, b.left - a.right));
  const dy = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom));
  return dx * dx + dy * dy;
}

function directional(from: DOMRect, candidates: HTMLElement[], dir: "up" | "down" | "left" | "right"): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const candidate of candidates) {
    const rect = rectOf(candidate);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    const dxc = cx - fx;
    const dyc = cy - fy;
    const primary = dir === "left" ? -dxc : dir === "right" ? dxc : dir === "up" ? -dyc : dyc;
    const secondary = dir === "left" || dir === "right" ? Math.abs(dyc) : Math.abs(dxc);
    if (primary <= 0) continue;
    const score = primary * primary + secondary * secondary * 4;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

let tvEnabled = false;

export function enableTvNavigation(): void {
  if (tvEnabled || typeof window === "undefined") return;
  tvEnabled = true;
  window.addEventListener(
    "keydown",
    (event: KeyboardEvent) => {
      // Tastele telecomenzilor TV (webOS/Tizen/Android TV) — normalizare:
      // „back" se comportă ca Backspace; tastele media lasă playerul să le proceseze.
      const tvKey = normalizeTvKey(event);
      if (tvKey === "back") {
        const historyState = (window.history.state || {}) as { tvBack?: boolean };
        if (historyState.tvBack !== false && window.history.length > 1) {
          window.history.back();
          event.preventDefault();
        }
        return;
      }
      if (tvKey) return;
      if (!SPATIAL_KEYS.has(event.key)) return;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const all = focusables();
      if (!all.length) return;

      if (event.key === "Enter" || event.key === " ") {
        if (active && all.includes(active)) {
          // lăsați comportamentul nativ (click pe buton/link)
          return;
        }
        const first = all[0];
        first?.focus();
        event.preventDefault();
        return;
      }
      if (event.key === "Escape") {
        (document.querySelector<HTMLElement>("[data-tv-escape]") ?? null)?.click?.();
        return;
      }

      const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[event.key] as
        | "up" | "down" | "left" | "right" | undefined;
      if (!dir) return;
      event.preventDefault();

      if (active && all.includes(active)) {
        const next = directional(rectOf(active), all.filter((el) => el !== active), dir);
        (next ?? active).focus();
      } else {
        all[0].focus();
      }
    },
    { passive: false }
  );
}

export function isTvNavigationEnabled(): boolean {
  return tvEnabled;
}

export function tvFocusProps(): Record<string, string> {
  return { "data-tv-focus": "true" };
}
