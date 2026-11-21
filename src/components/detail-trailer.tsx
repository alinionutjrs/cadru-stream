"use client";

import { useEffect, useState } from "react";
import { Play, X } from "lucide-react";
import { useStorageField } from "@/lib/storage/hooks";
import { normalizePreferences } from "@/lib/storage/preferences";

/** Trailer YouTube — se încarcă la cerere sau automat când „Trailers automate" e activ. */
export function DetailTrailer({ youtubeKey }: { youtubeKey: string }) {
  const [open, setOpen] = useState(false);
  const [prefs] = useStorageField<Record<string, unknown>>("cadru-next.preferences");
  const site = normalizePreferences(prefs);

  useEffect(() => {
    if (site.autoTrailers) setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [youtubeKey]);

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
        src={`https://www.youtube-nocookie.com/embed/${youtubeKey}?autoplay=1&mute=${site.autoTrailers ? 1 : 0}&rel=0`}
        title="Trailer"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    </div>
  );
}
