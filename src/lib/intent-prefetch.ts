"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Prefetch pe INTENȚIE (pattern-ul oficial Next.js pentru liste mari):
 * — cardurile au `prefetch={false}` (fără bombardare de RSC la viewport)
 * — hover ținut ≥120ms (dwell → intenție reală, nu „zbor peste rând") → prefetch
 * — focus D-pad/tastatură → prefetch imediat (Mod TV)
 * — touchstart (mobil) → prefetch
 * — dedup per sesiune + limită de cereri simultane (MAX_INFLIGHT)
 * Rutele dinamice expiră din Router Cache în ~30s — exact de aceea prefetch-ul
 * se face LA MOMENTUL INTENȚIEI, nu devansat.
 */

const prefetched = new Set<string>();
let inflight = 0;
const MAX_INFLIGHT = 8;

export function useIntentPrefetch(href: string, enabled = true) {
  const router = useRouter();
  const timer = useRef<number | null>(null);

  const fire = useCallback(() => {
    if (!enabled || prefetched.has(href) || inflight >= MAX_INFLIGHT) return;
    prefetched.add(href);
    inflight++;
    try {
      Promise.resolve(router.prefetch(href))
        .catch(() => {})
        .finally(() => {
          inflight = Math.max(0, inflight - 1);
        });
    } catch {
      inflight = Math.max(0, inflight - 1);
    }
  }, [enabled, href, router]);

  const schedule = useCallback(() => {
    if (!enabled || prefetched.has(href)) return;
    if (timer.current !== null) return; // deja programat
    timer.current = window.setTimeout(() => {
      timer.current = null;
      fire();
    }, 120);
  }, [enabled, fire, href]);

  const cancel = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => cancel, [cancel]);

  return {
    onPointerEnter: schedule,
    onPointerLeave: cancel,
    // focus: navigare TV cu D-pad — instant, fără dwell
    onFocus: fire,
    onTouchStart: schedule,
  };
}
