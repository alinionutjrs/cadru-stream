"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
    // TV (webOS/Tizen): fără prefetch la pointer-sweep/touch — HTTP-ul TV e lent și
    // prefetch-urile concurează cu imaginile vizibile (lag). Focus D-pad rămâne neafectat.
    if (typeof document !== "undefined" && document.documentElement.classList.contains("tv-mode")) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(hover: none)").matches) return;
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


/* ────────────── Trailer preview la dwell (semnătura Netflix) ────────────── */

let currentTrailerOwner: string | null = null;

export function useTrailerPreview(kind: "movie" | "tv", id: number, enabled = true) {
  const [trailerUrl, setTrailerUrl] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const abort = useRef<AbortController | null>(null);

  const clear = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    abort.current?.abort();
    abort.current = null;
    if (currentTrailerOwner === `${kind}:${id}`) currentTrailerOwner = null;
    setTrailerUrl(null);
  }, [kind, id]);

  const start = useCallback(() => {
    if (!enabled || trailerUrl || timer.current !== null) return;
    // TV / touch / reduce-motion: fără previzualizări (doar hover real)
    if (document.documentElement.classList.contains("tv-mode")) return;
    if (window.matchMedia?.("(hover: none)").matches) return;
    timer.current = window.setTimeout(async () => {
      timer.current = null;
      const key = `${kind}:${id}`;
      if (currentTrailerOwner && currentTrailerOwner !== key) return; // o singură previzualizare activă
      currentTrailerOwner = key;
      abort.current = new AbortController();
      try {
        const res = await fetch(`/api/tmdb/${kind}/${id}/videos?language=en-US&include_video_language=en,ro,null`, { signal: abort.current.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { results?: { site: string; type: string; key: string; official?: boolean }[] };
        const vids = (data.results || []).filter((v) => /youtube/i.test(v.site || "") && (v.type === "Trailer" || v.type === "Teaser") && !!v.key);
        const pick = vids.find((v) => v.official) || vids[0];
        if (pick && currentTrailerOwner === key) {
          setTrailerUrl(`https://www.youtube.com/embed/${pick.key}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&loop=1&playlist=${pick.key}&playsinline=1`);
        }
      } catch {
        /* previzualizarea e best-effort */
      }
    }, 1500);
  }, [enabled, id, kind, trailerUrl]);

  useEffect(() => clear, [clear]);

  return { trailerUrl, onPointerEnter: start, onPointerLeave: clear };
}
