"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type Hls from "hls.js";

export interface HlsLevel { height: number; bitrate: number }
export interface HlsAudioTrack { id: number; name: string; lang: string }

/**
 * MediaCapabilities — încarcă hls.js doar când este necesar (dynamic import,
 * nu se încarcă pe homepage) și alege motorul nativ pe Safari/iOS/tvOS/Tizen.
 */
export function useHlsEngine(
  videoRef: RefObject<HTMLVideoElement | null>,
  src: string | null,
  onQuality?: (levels: HlsLevel[]) => void,
  onAudioTracks?: (tracks: HlsAudioTrack[]) => void
) {
  const [engine, setEngine] = useState<"hlsjs" | "native" | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !src) return;
    const video: HTMLVideoElement = videoEl;

    const nativeHls = video.canPlayType("application/vnd.apple.mpegurl") !== "";
    let cancelled = false;

    async function attach(): Promise<void> {
      const isSafariLike = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
      const isTv = /Tizen|Web0S|WebOS|SMART-TV|GoogleTV|AFT/i.test(navigator.userAgent);

      if (nativeHls && (isSafariLike || isTv || !window.MediaSource)) {
        video.src = src as string;
        setEngine("native");
        return;
      }
      if (!window.MediaSource) {
        video.src = src as string;
        setEngine("native");
        return;
      }
      try {
        const { default: HlsCtor } = await import("hls.js");
        if (cancelled) return;
        if (!HlsCtor.isSupported()) {
          video.src = src as string;
          setEngine("native");
          return;
        }
        const hls = new HlsCtor({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 90,
          maxBufferLength: 30,
        });
        hlsRef.current = hls;
        hls.loadSource(src as string);
        hls.attachMedia(video);
        hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
          onQuality?.(
            hls.levels.map((l) => ({ height: l.height || 0, bitrate: l.bitrate }))
          );
          setEngine("hlsjs");
        });
        hls.on(HlsCtor.Events.AUDIO_TRACKS_UPDATED, () => {
          onAudioTracks?.(
            hls.audioTracks.map((t, i) => ({ id: i, name: t.name || t.lang || `Pistă ${i + 1}`, lang: t.lang || "" }))
          );
        });
        hls.on(HlsCtor.Events.ERROR, (_event, data) => {
          if (data.fatal && data.type === "networkError") {
            hls.startLoad();
          }
        });
      } catch {
        video.src = src as string;
        setEngine("native");
      }
    }

    attach();
    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
      video.removeAttribute("src");
      video.load();
      setEngine(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  return { engine, hls: hlsRef };
}
