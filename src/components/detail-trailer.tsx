"use client";

import { useState } from "react";
import { Play, X } from "lucide-react";

/** Trailer YouTube — se încarcă doar la cerere (performance: zero iframe pe load). */
export function DetailTrailer({ youtubeKey }: { youtubeKey: string }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn glass trailer-btn" onClick={() => setOpen(true)} data-tv-focus>
        <Play size={15} aria-hidden /> Vezi trailerul
      </button>
    );
  }
  return (
    <div className="trailer-frame">
      <button type="button" className="trailer-close" onClick={() => setOpen(false)} aria-label="Închide trailerul">
        <X size={16} aria-hidden />
      </button>
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${youtubeKey}?autoplay=1&rel=0`}
        title="Trailer"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    </div>
  );
}
