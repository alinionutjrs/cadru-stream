"use client";

import { useMemo } from "react";
import { formatVttTimestamp } from "@/lib/subtitle-file";

export interface RenderCue {
  start: number;
  end: number;
  text: string;
}

/**
 * Overlay de subtitrări randat de CADRU (nu de browser) — controlează total:
 * offset, drift, mărime, culoare, fundal, font, glow și poziție.
 * Rulată pe video time prin ref, fără re-randări per frame.
 */
export function SubtitleOverlay({
  cues,
  currentTime,
  offset,
  driftPerHour,
  size,
  color,
  background,
  font,
  glow,
  position,
}: {
  cues: RenderCue[];
  currentTime: number;
  offset: number;
  driftPerHour: number;
  size: number;
  color: string;
  background: string;
  font: string;
  glow: boolean;
  position: "bottom" | "middle" | "top";
}) {
  const effective = offset + (driftPerHour * currentTime) / 3600;
  const activeCue = useMemo(() => {
    const t = currentTime - effective;
    return cues.find((cue) => cue.start <= t && cue.end >= t) || null;
  }, [cues, currentTime, effective]);

  const colorMap: Record<string, string> = {
    white: "#fff", yellow: "#fff176", cyan: "#80ffff", magenta: "#ff82de",
  };
  const bgMap: Record<string, string> = {
    dark: "rgba(0,0,0,.72)", clear: "transparent", solid: "#000",
  };

  return (
    <div className={`subtitle-overlay ${position}`} aria-live="polite" aria-atomic="true">
      {activeCue ? (
        <div
          className="subtitle-overlay-cue"
          style={{
            fontSize: `${size / 100 + 0.05}em`,
            color: colorMap[color] || "#fff",
            background: bgMap[background] || "rgba(0,0,0,.72)",
            fontFamily: font,
            textShadow: glow ? "0 0 6px #000, 0 1px 4px #000" : "0 1px 2px #000",
            whiteSpace: "pre-line",
          }}
        >
          {activeCue.text}
        </div>
      ) : null}
    </div>
  );
}

/** Rând helper pentru debugging/preview offset în meniul de sincronizare. */
export function cuePreview(cue: RenderCue, offset: number): string {
  return `${formatVttTimestamp(Math.max(0, cue.start + offset))} — ${cue.text.slice(0, 48)}`;
}
