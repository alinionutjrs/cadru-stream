"use client";

import { useEffect, useState } from "react";
import { Activity, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";

interface HealthPayload {
  catalog: boolean;
  build: string;
  upstream: { active: number; queued: number };
  cache: { entries: number; bytes: number };
  sources: { name: string; successes: number; failures: number; consecutive: number }[];
  providers?: {
    subtitles: { active: string[]; requireKeys: Record<string, boolean> };
    catalog: { tmdb: boolean; tvmaze: boolean; anilist: boolean; external: Record<string, boolean> };
  };
}

/** Diagnoze: sănătate servere, capabilități media, stocare. */
export default function DiagnosticsPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [capabilities, setCapabilities] = useState<{ name: string; supported: boolean }[]>([]);
  const [storageBytes, setStorageBytes] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((res) => res.json())
      .then(setHealth)
      .catch(() => setHealth(null));

    const video = document.createElement("video");
    setCapabilities([
      { name: "HLS nativ", supported: video.canPlayType("application/vnd.apple.mpegurl") !== "" },
      { name: "MSE (hls.js)", supported: !!window.MediaSource },
      { name: "MP4 / H.264", supported: video.canPlayType('video/mp4; codecs="avc1.42E01E"') !== "" },
      { name: "WebM / VP9", supported: video.canPlayType('video/webm; codecs="vp9"') !== "" },
      { name: "HEVC", supported: video.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"') !== "" },
      { name: "AV1", supported: video.canPlayType('video/mp4; codecs="av01.0.05M.08"') !== "" },
      { name: "WebVTT", supported: typeof window.TextTrack !== "undefined" },
      { name: "Picture-in-Picture", supported: document.pictureInPictureEnabled },
      { name: "Web Audio (VAD)", supported: !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext) },
      { name: "Fullscreen API", supported: !!document.fullscreenEnabled },
    ]);

    try {
      let total = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith("cadru")) continue;
        total += key.length + (localStorage.getItem(key) || "").length;
      }
      setStorageBytes(total);
    } catch {
      setStorageBytes(-1);
    }
  }, []);

  return (
    <div className="page-diagnostics">
      <h1 className="page-title"><Activity size={20} aria-hidden /> Diagnoze</h1>

      <section className="settings-card">
        <h2 className="section-title">Servere</h2>
        {!health && <p className="note error">API-ul de sănătate nu răspunde.</p>}
        {health && (
          <ul className="diag-list">
            <li><CheckCircle2 size={14} className="ok" aria-hidden /> Catalog TMDB: {health.catalog ? "activ" : "neconfigurat"}</li>
            <li>Build: <span className="mono">{health.build}</span></li>
            <li>Cache server: {health.cache.entries} intrări</li>
            <li>Upstream: {health.upstream.active} active, {health.upstream.queued} în așteptare</li>
            {health.sources.map((source) => (
              <li key={source.name}>
                {source.consecutive > 2 ? <XCircle size={14} className="bad" aria-hidden /> : <CheckCircle2 size={14} className="ok" aria-hidden />}
                Server <span className="mono">{source.name}</span>: {source.successes} reușite, {source.failures} eșecuri
              </li>
            ))}
            {health.providers && (
              <li>
                Subtitrări active: {health.providers.subtitles.active.join(", ")} —
                {" "}adaptoare cu chei: {Object.entries(health.providers.subtitles.requireKeys).map(([key, on]) => `${key}: ${on ? "activ" : "lipsă"}`).join(", ")}
              </li>
            )}
          </ul>
        )}
      </section>

      <section className="settings-card">
        <h2 className="section-title">Capabilități media ale acestui dispozitiv</h2>
        <ul className="diag-list">
          {capabilities.map((cap) => (
            <li key={cap.name}>
              {cap.supported ? <CheckCircle2 size={14} className="ok" aria-hidden /> : <AlertTriangle size={14} className="warn" aria-hidden />}
              {cap.name}: {cap.supported ? "suportat" : "nesuportat"}
            </li>
          ))}
        </ul>
        <p className="note">Recomandare TV: Tizen/webOS folosesc hls.js (MSE); Safari/tvOS folosesc HLS nativ. Codec-urile HEVC/AV1 sunt utile pe televizoare recente.</p>
      </section>

      <section className="settings-card">
        <h2 className="section-title">Stocare locală (profiluri)</h2>
        <p className="note">
          {storageBytes === null ? "Se calculează…" : storageBytes >= 0 ? `Date CADRU: ~${(storageBytes / 1024).toFixed(1)} KB în localStorage.` : "Stocarea nu este disponibilă (mod privat)."}
        </p>
      </section>
    </div>
  );
}
