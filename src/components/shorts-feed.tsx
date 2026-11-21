"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ShortsItem } from "@/app/shorts/page";

/**
 * Feed vertical scroll-snap: un trailer pe ecran. Doar slide-ul VIZIBIL montază
 * iframe-ul YouTube (perf + autentice: nu pornim 10 video-uri simultan).
 * Săgețile sus/jos navighează între slide-uri (D-pad friendly).
 */
export function ShortsFeed({ items }: { items: ShortsItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const slides = [...el.querySelectorAll<HTMLElement>(".short-slide")];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
            setActiveIndex(slides.indexOf(entry.target as HTMLElement));
          }
        }
      },
      { root: el, threshold: [0.6] }
    );
    slides.forEach((s) => observer.observe(s));
    const onKey = (e: KeyboardEvent) => {
      const idx = slides.findIndex((s) => Math.abs(s.getBoundingClientRect().top - el.getBoundingClientRect().top) < el.clientHeight / 2);
      if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        slides[Math.min(idx + 1, slides.length - 1)]?.scrollIntoView({ behavior: "smooth" });
      }
      if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        slides[Math.max(idx - 1, 0)]?.scrollIntoView({ behavior: "smooth" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      observer.disconnect();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="shorts-feed" ref={ref} data-tv-focus tabIndex={-1} aria-label="Feed de trailere">
      {items.map((item, i) => (
        <section key={`${item.kind}-${item.id}`} className="short-slide" aria-label={`Trailer ${item.title}`}>
          <div className="short-media">
            {item.backdrop && <img src={`https://image.tmdb.org/t/p/w780${item.backdrop}`} alt="" loading="lazy" aria-hidden />}
          </div>
          {i === activeIndex ? (
            <iframe
              className="short-frame"
              src={`https://www.youtube-nocookie.com/embed/${item.youtubeKey}?autoplay=1&mute=1&loop=1&playlist=${item.youtubeKey}&controls=1&rel=0&modestbranding=1`}
              title={`Trailer ${item.title}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : (
            <button type="button" className="short-frame short-placeholder" data-tv-focus onClick={() => setActiveIndex(i)} aria-label={`Arată trailerul ${item.title}`}>
              <span className="short-play-hint" aria-hidden>▶</span>
            </button>
          )}
          <div className="short-info">
            <Link href={`/watch/${item.kind}/${item.id}`} className="short-watch" data-tv-focus>
              ▶ Redare
            </Link>
            <h2 className="short-name">{item.title}</h2>
            <p className="short-meta">
              {item.year}
              {item.rating ? ` · ${item.rating.toFixed(1)} ★` : ""} · {item.kind === "movie" ? "Film" : "Serial"}
            </p>
            <p className="short-overview">{item.overview.slice(0, 220)}</p>
          </div>
        </section>
      ))}
    </div>
  );
}
