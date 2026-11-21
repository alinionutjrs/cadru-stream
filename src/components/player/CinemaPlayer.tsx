"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play, Pause, Volume2, Volume1, VolumeX, Maximize, Minimize,
  PictureInPicture2, SkipBack, SkipForward, Settings, Subtitles as SubtitlesIcon,
  ListVideo, Server, AudioWaveform, Airplay, Gauge, Timer,
  Check, RotateCcw, Upload, WifiOff, MonitorPlay, RefreshCw,
} from "lucide-react";

import { buildEmbedUrl, nextEmbedAfter, presentServer, SERVER_SOURCES, type MediaKind } from "@/lib/servers";
import { normalizeTvKey } from "@/lib/tv-keys";
import { roSourceNames } from "@/lib/subtitle-meta";
import { normalizePreferences } from "@/lib/storage/preferences";
import { parseCues, srtToVtt, type SubtitleCue } from "@/lib/subtitle-file";
import { alignWithReference, alignWithVadEnvelope, describeCorrection } from "@/lib/sync-engine";
import { offsetKey, readOffsets, saveOffset, clearOffset, findExactOffset } from "@/lib/storage/sub-offsets";
import { normalizePlayerSettings, historyKey, type PlayerSettings } from "@/lib/storage/profiles";
import { useActiveProfile, useStorageField } from "@/lib/storage/hooks";
import { formatTimecode } from "@/lib/format";
import { useHlsEngine, type HlsLevel, type HlsAudioTrack } from "./use-hls";
import { SubtitleOverlay } from "./subtitle-overlay";
import { PlayerMenu, MenuRow, MenuSection } from "./menus";
import { startVadCapture, type VadSession } from "./sync-audio";

/* ------------------------------- Tipuri ------------------------------- */

interface CaptionOption { url: string; lang: string; label: string }
interface ResolvePayload { streams: { url: string; format: string; label: string }[]; captions: CaptionOption[]; server: string; attempts: string[] }

export interface SeasonSummary { id: number; name: string; season_number: number; episode_count: number }
export interface EpisodeSummary { number: number; name: string; air_date: string | null; still_path: string | null; overview: string }

export interface CinemaPlayerProps {
  title: string;
  item: { kind: MediaKind; id: number };
  poster: string | null;
  backdrop: string | null;
  season: string;
  episode: string;
  initialProvider: string;
  autoplay: boolean;
  imdbId?: string | null;
  seasons: SeasonSummary[];
  episodes: EpisodeSummary[];
  nextEpisodeHref: string | null;
  nextEpisodeLabel: string | null;
}

type Phase = "resolving" | "loading" | "playing" | "timeout" | "error" | "embed";
type MenuId = "none" | "servers" | "subtitles" | "sync" | "episodes" | "settings" | "quality" | "audio" | "rate" | "captions" | "heard";
type SyncState = { running: boolean; strategy: "reference" | "audio" | null; progress: number; message: string; done: boolean } | null;

const CAPTION_COLORS: Record<string, string> = { white: "#fff", yellow: "#fff176", cyan: "#80ffff", magenta: "#ff82de" };
const CAPTION_BG: Record<string, string> = { dark: "rgba(0,0,0,.72)", clear: "transparent", solid: "#000" };
const CAPTION_FONTS: Record<string, string> = { clean: "system-ui", classic: "Arial", rounded: '"Trebuchet MS"' };

/* --------------------------- Componenta --------------------------- */

export function CinemaPlayer(props: CinemaPlayerProps) {
  const { title, item, season, episode, initialProvider } = props;
  const isTv = item.kind === "tv";

  const profile = useActiveProfile();
  const profileId = profile.active;
  const [settings, setSettings] = useStorageField<ReturnType<typeof normalizePlayerSettings>>("cadru-next.player-settings");
  const prefs = useMemo(() => normalizePlayerSettings(settings), [settings]);
  const updateSettings = useCallback((patch: Partial<PlayerSettings>) => {
    const current = normalizePlayerSettings(settings);
    setSettings({ ...current, ...patch });
  }, [settings, setSettings]);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const hideTimer = useRef<number | null>(null);
  const progressSaved = useRef(0);
  const resumeAt = useRef<number | null>(null);
  const vadRef = useRef<VadSession | null>(null);

  /* ------------------------------ Stare ------------------------------ */
  const [phase, setPhase] = useState<Phase>("resolving");
  const [statusMessage, setStatusMessage] = useState("Se verifică sursele video…");
  const [source, setSource] = useState<string>(initialProvider === "vidking" ? "wing" : initialProvider);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [resolveInfo, setResolveInfo] = useState<ResolvePayload | null>(null);
  const [failedSources, setFailedSources] = useState<Set<string>>(new Set());
  const [levels, setLevels] = useState<HlsLevel[]>([]);
  const [audioTracks, setAudioTracks] = useState<HlsAudioTrack[]>([]);

  const [mediaState, setMediaState] = useState({ playing: false, duration: 0, time: 0, buffered: 0, volume: 1, muted: false, rate: 1 });
  const [controlsVisible, setControlsVisible] = useState(true);
  const [menu, setMenu] = useState<MenuId>("none");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pipActive, setPipActive] = useState(false);
  const [toast, setToast] = useState("");

  const [remoteCaptions, setRemoteCaptions] = useState<CaptionOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchNote, setSearchNote] = useState("");
  const [localCaptions, setLocalCaptions] = useState<CaptionOption[]>([]);
  const [activeCaption, setActiveCaption] = useState<CaptionOption | null>(null);
  const [cues, setCues] = useState<SubtitleCue[]>([]);
  const [syncOffset, setSyncOffset] = useState(0);
  const [syncDrift, setSyncDrift] = useState(0);
  const [syncState, setSyncState] = useState<SyncState>(null);
  const [syncMemoryNote, setSyncMemoryNote] = useState("");
  const [cueQuery, setCueQuery] = useState("");
  const [episodes, setEpisodes] = useState<EpisodeSummary[]>(props.episodes);
  const [activeSeason, setActiveSeason] = useState(season);
  // Buclă + viteză persistente — aplicate la fiecare schimbare de stream.
  useEffect(() => {
    const v = videoRef.current;
    if (v) v.loop = prefs.loop;
  }, [prefs.loop, streamUrl]);

  useEffect(() => {
    const v = videoRef.current;
    if (v && v.playbackRate !== prefs.rate) v.playbackRate = prefs.rate;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.rate, streamUrl]);

  const [quality, setQuality] = useState<string>("auto");
  const [audioTrack, setAudioTrack] = useState<number>(-1);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [online, setOnline] = useState(true);
  // Canalul nativ ales de utilizator: „auto" (Wing → VidSpark) sau doar VidSpark.
  const [nativeProvider, setNativeProvider] = useState<"auto" | "vidora">("auto");
  // Meniul Setări (stil cinejoy.pk): tab-uri interne.
  const [settingsTab, setSettingsTab] = useState<"redare" | "video" | "audio" | "subtitrari" | "avansat">("redare");
  // Redarea automată rulează o singură dată per stream (nu se redeclanșează la pauză/redare).
  const autoPlayedForRef = useRef<Set<string>>(new Set());
  // Preferințele site-ului (stil episoade, spoiler-free, intro auto-sărit)
  const [sitePrefsRaw] = useStorageField<Record<string, unknown>>("cadru-next.preferences");
  const sitePrefs = useMemo(() => normalizePreferences(sitePrefsRaw), [sitePrefsRaw]);
  const introSkippedForRef = useRef<Set<string>>(new Set());

  const isNative = source === "wing" || source === "direct";
  const { hls } = useHlsEngine(videoRef, isNative ? streamUrl : null, setLevels, setAudioTracks);

  const captionTotalOffset = prefs.captionOffset + syncOffset;
  const allCaptions = useMemo(
    () => [...resolveInfo?.captions ?? [], ...remoteCaptions, ...localCaptions].filter(
      (c, i, arr) => arr.findIndex((x) => x.url === c.url) === i
    ),
    [resolveInfo, remoteCaptions, localCaptions]
  );

  /* ------------------------- Rețea & rezolvare ------------------------- */

  const telemetry = useCallback((name: string, value = 1) => {
    fetch("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, value }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);

  const resolveWing = useCallback(async (provider?: "wing" | "vidora"): Promise<boolean> => {
    setPhase("resolving");
    setStatusMessage("Se verifică sursele video…");
    try {
      const params = new URLSearchParams({ type: item.kind, id: String(item.id) });
      if (isTv) { params.set("s", season); params.set("e", episode); }
      if (provider) params.set("provider", provider);
      const res = await fetch(`/api/resolve?${params}`, { cache: "no-store", signal: AbortSignal.timeout(40000) });
      const data = (await res.json()) as ResolvePayload & { error?: string };
      if (data.streams?.length) {
        setResolveInfo(data);
        setStreamUrl(data.streams[0].url);
        setSource("wing");
        setNativeProvider(data.server === "vidora" ? "vidora" : "auto");
        setPhase("loading");
        return true;
      }
      setResolveInfo({ streams: [], captions: data.captions ?? [], server: data.server, attempts: data.attempts });
      return false;
    } catch {
      return false;
    }
  }, [item.kind, item.id, season, episode, isTv]);

  const switchToEmbed = useCallback((target: string, auto: boolean, fromLabel = "Wing") => {
    const url = buildEmbedUrl(target, item.kind, String(item.id), season, episode);
    if (!url) return;
    telemetry("source_switch", 1);
    setSource(target);
    setPhase("embed");
    setStreamUrl(null);
    if (auto) {
      setToast(`${fromLabel} nu a răspuns — s-a trecut automat la ${presentServer(target).alias}.`);
      setStatusMessage("");
    } else {
      setStatusMessage("");
    }
  }, [item.kind, item.id, season, episode, telemetry]);

  // Rezolvarea inițială + failover
  useEffect(() => {
    let alive = true;
    (async () => {
      const wantWing = source === "wing";
      if (wantWing) {
        const ok = await resolveWing();
        if (!alive) return;
        if (!ok) {
          const failed = new Set(failedSources).add("wing");
          setFailedSources(failed);
          if (prefs.embedFailover) {
            const next = nextEmbedAfter("vidsrc", failed, prefs.embedOrder);
            if (next) switchToEmbed(next, true);
            else { setPhase("error"); setStatusMessage("Nicio sursă disponibilă pentru acest titlu."); }
          } else {
            setPhase("error");
            setStatusMessage("Serverele Wing au eșuat. Selectează un player din meniul Surse.");
          }
        }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.kind, item.id, season, episode]);

  // Timeout hard 25 s pe sursa nativă → failover (comportament original)
  useEffect(() => {
    if (!isNative || phase !== "loading") return;
    const timer = window.setTimeout(() => {
      setPhase((current) => current);
      const video = videoRef.current;
      if (video && video.readyState >= 2) return;
      telemetry("media_error", 1);
      const failed = new Set(failedSources).add(source);
      setFailedSources(failed);
      if (prefs.embedFailover) {
        const next = nextEmbedAfter(source, failed, prefs.embedOrder);
        if (next) switchToEmbed(next, true);
        else setPhase("error");
      } else setPhase("timeout");
    }, 25000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamUrl, phase]);

  /* ------------------------- Subtitrări ------------------------- */
  const loadCueText = useCallback(async (caption: CaptionOption): Promise<SubtitleCue[]> => {
    try {
      const res = await fetch(caption.url, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const text = await res.text();
      return parseCues(text);
    } catch {
      return [];
    }
  }, []);

  const selectCaption = useCallback((caption: CaptionOption | null) => {
    setActiveCaption(caption);
    if (!caption) { setCues([]); return; }
    loadCueText(caption).then((parsed) => {
      if (parsed.length) setCues(parsed);
      else setToast("Subtitrarea nu a putut fi încărcată. Încearcă o altă versiune.");
    });
    // memorie de sincronizare pentru această versiune
    const release = releaseOf(caption);
    const map = readOffsets(profileId);
    const saved = findExactOffset(map, offsetKey({ kind: item.kind, id: String(item.id), season, episode, server: source, release }));
    if (saved) {
      setSyncOffset(saved.offset);
      setSyncDrift(saved.drift);
      setSyncMemoryNote(`Sincronizare memorată: ${saved.offset > 0 ? "+" : "−"}${Math.abs(saved.offset).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} s (${saved.method === "manual" ? "manual" : saved.method === "audio" ? "audio" : "referință"}).`);
    } else {
      setSyncOffset(0);
      setSyncDrift(0);
      setSyncMemoryNote("");
    }
  }, [loadCueText, profileId, item.kind, item.id, season, episode, source]);

  // Alegerea explicită a utilizatorului (meniu / upload) — blochează upgrade-urile automate
  const userCaptionChoiceRef = useRef(false);
  const chooseCaption = useCallback((caption: CaptionOption | null) => {
    userCaptionChoiceRef.current = true;
    setMenu("none");
    selectCaption(caption);
  }, [selectCaption]);

  const searchSubtitles = useCallback(async () => {
    setSearching(true);
    setSearchNote("Se caută subtitrările disponibile…");
    try {
      const params = new URLSearchParams({ type: item.kind, id: String(item.id) });
      if (isTv) { params.set("s", season); params.set("e", episode); }
      const res = await fetch(`/api/subtitles?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { captions: CaptionOption[]; romanianAvailable: boolean; providersMissingKeys?: string[] };
      setRemoteCaptions(data.captions);
      setSearchNote(
        data.romanianAvailable
          ? "Subtitrare română găsită."
          : data.providersMissingKeys?.length
            ? "Nicio subtitrare română la sursele active. Adaptoarele extinse necesită chei API."
            : "Sursele consultate nu oferă momentan română pentru acest titlu."
      );
    } catch {
      setSearchNote("Căutarea subtitrărilor nu răspunde. Reîncearcă.");
    } finally {
      setSearching(false);
    }
  }, [item.kind, item.id, season, episode, isTv]);

  // Căutare automată la schimbarea conținutului — necondiționată: RO obligatoriu
  // vine din toate sursele, deci căutarea pornește mereu; selecția o face efectele de mai jos.
  useEffect(() => {
    searchSubtitles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.kind, item.id, season, episode]);

  // RO obligatoriu: upgrade automat la română ori de câte ori o versiune apare
  // (inclusiv din engleză/native), respectând alegerea explicită a utilizatorului.
  useEffect(() => {
    if (!allCaptions.length) return;
    const ro = allCaptions.find((c) => c.lang === "ro");
    if (ro && !userCaptionChoiceRef.current) {
      if (activeCaption?.url !== ro.url) selectCaption(ro);
      return;
    }
    if (!activeCaption && prefs.autoCaptions) {
      const pick = allCaptions.find((c) => c.lang === "en") || null;
      if (pick) selectCaption(pick);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allCaptions]);

  const uploadSubtitle = useCallback((file: File) => {
    userCaptionChoiceRef.current = true;
    if (file.size > 2_000_000) { setToast("Fișierul depășește 2 MB."); return; }
    file.text().then((text) => {
      try {
        const vtt = srtToVtt(text);
        const cuesParsed = parseCues(vtt);
        const caption: CaptionOption = { url: URL.createObjectURL(new Blob([vtt], { type: "text/vtt" })), lang: "und", label: `${file.name.slice(0, 100)} · local` };
        setLocalCaptions((prev) => [...prev, caption]);
        setActiveCaption(caption);
        setCues(cuesParsed);
        setToast("");
      } catch {
        setToast("Fișier SRT sau WebVTT invalid.");
      }
    });
  }, []);

  /* --------------------- Sync to Audio --------------------- */

  const referenceCues = useMemo(() => {
    // Referință sincronă: subtitrările integrate streamului Wing (sunt sincrone cu video).
    const builtin = resolveInfo?.captions ?? [];
    return activeCaption && builtin.some((c) => c.url === activeCaption.url) ? null : builtin[0] ?? null;
  }, [resolveInfo, activeCaption]);

  const runSyncReference = useCallback(async (): Promise<boolean> => {
    if (!cues.length) return false;
    let reference: SubtitleCue[] | null = null;
    if (referenceCues && referenceCues.url !== activeCaption?.url) {
      reference = await loadCueText(referenceCues);
    }
    if (!reference?.length) return false;
    const result = alignWithReference(cues, reference);
    if (result.method === "unavailable") return false;
    applySyncResult(result.offsetSeconds, result.driftPerHour, "reference", result.confidence);
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues, referenceCues, activeCaption, loadCueText]);

  const applySyncResult = useCallback((offset: number, drift: number, method: "reference" | "audio" | "manual", confidence: number) => {
    setSyncOffset(offset);
    setSyncDrift(drift);
    setSyncState({ running: false, strategy: null, progress: 1, done: true, message: "" });
    const { diagnosis, correction } = describeCorrection({ method, offsetSeconds: offset, driftPerHour: drift });
    setToast(`${diagnosis} ${correction}${confidence < 0.5 && method !== "manual" ? " · încredere scăzută" : ""}`);
    saveOffset(profileId, offsetKey({ kind: item.kind, id: String(item.id), season, episode, server: source, release: releaseOf(activeCaption) }), {
      offset, drift, method, confidence, updated: Date.now(),
    });
  }, [profileId, item.kind, item.id, season, episode, source, activeCaption]);

  const runSyncAudio = useCallback(async (): Promise<boolean> => {
    const video = videoRef.current;
    if (!video) return false;
    if (video.paused) {
      setToast("Pornește redarea pentru analiză audio (45 s).");
      return false;
    }
    const session = await startVadCapture(video, 45, (ratio) => {
      setSyncState({ running: true, strategy: "audio", progress: ratio, message: "Se analizează audio… ține redarea activă.", done: false });
    });
    if (!session) {
      setToast("Analiza audio nu este disponibilă pentru această sursă (de ex. HLS nativ Safari). Folosește ajustarea manuală sau „Replica auzită”.");
      return false;
    }
    vadRef.current = session;
    window.setTimeout(() => {
      const envelope = session.getEnvelope();
      vadRef.current = null;
      const effective = captionTotalOffset;
      const windowSeconds = envelope.length * 0.05;
      const t0 = video.currentTime - windowSeconds;
      const shifted: SubtitleCue[] = cues
        .filter((c) => c.end + effective > t0 && c.start + effective < t0 + windowSeconds)
        .map((c) => ({ start: c.start + effective - t0, end: c.end + effective - t0, text: c.text }));
      const result = alignWithVadEnvelope(envelope, 50, shifted, windowSeconds, 60);
      if (result.method === "unavailable" || result.matched === 0) {
        setSyncState({ running: false, strategy: null, progress: 1, done: true, message: "" });
        setToast("Sincronizarea audio nu a putut fi determinată (semnal sau replici insuficiente). Folosește ajustarea manuală.");
        return;
      }
      applySyncResult(Math.round((effective + result.offsetSeconds) * 10) / 10, 0, "audio", result.confidence);
    }, 46000);
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues, captionTotalOffset, applySyncResult]);

  const runSync = useCallback(async () => {
    if (syncState?.running) return;
    setSyncState({ running: true, strategy: "reference", progress: 0.1, message: "Se caută o referință sincronizată…", done: false });
    const okRef = await runSyncReference();
    if (okRef) return;
    setSyncState({ running: true, strategy: "audio", progress: 0.05, message: "Nicio referință compatibilă — analiză audio (45 s).", done: false });
    const okAudio = await runSyncAudio();
    if (!okAudio) {
      setSyncState({ running: false, strategy: null, progress: 1, done: true, message: "" });
    }
  }, [syncState, runSyncReference, runSyncAudio]);

  const resetSync = useCallback(() => {
    setSyncOffset(0);
    setSyncDrift(0);
    setSyncMemoryNote("");
    clearOffset(profileId, offsetKey({ kind: item.kind, id: String(item.id), season, episode, server: source, release: releaseOf(activeCaption) }));
    setToast("Sincronizarea automată a fost anulată.");
  }, [profileId, item.kind, item.id, season, episode, source, activeCaption]);

  const manualAdjust = useCallback((delta: number) => {
    const next = Math.round((syncOffset + delta) * 10) / 10;
    applySyncResult(next, syncDrift, "manual", 1);
  }, [syncOffset, syncDrift, applySyncResult]);

  // „Replica auzită” — click pe textul replicii când auzi începutul ei
  const heardCue = useCallback((cue: SubtitleCue) => {
    const delta = Math.round((videoRef.current?.currentTime ?? 0) - cue.start);
    if (!Number.isFinite(delta) || Math.abs(delta) > 600) {
      setToast("Diferența depășește 10 minute. Alege subtitrarea potrivită pentru această versiune.");
      return;
    }
    applySyncResult(Math.round(delta * 10) / 10, syncDrift, "manual", 1);
    setMenu("none");
  }, [applySyncResult, syncDrift]);

  const filteredCues = useMemo(() => {
    const q = cueQuery.trim().toLocaleLowerCase("ro");
    return q.length >= 2 ? cues.filter((c) => c.text.toLocaleLowerCase("ro").includes(q)).slice(0, 12) : [];
  }, [cueQuery, cues]);

  /* --------------------- Redare, progres, istoric --------------------- */

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    setOnline(navigator.onLine);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
  }, []);

  // Reia progresul din istoric
  useEffect(() => {
    try {
      const raw = localStorage.getItem(profileId === "default" ? "cadru-next.history" : `cadru.profile.${profileId}.cadru-next.history`);
      const list = JSON.parse(raw || "[]") as { item: { kind: string; id: number }; time: number; season?: string; episode?: string }[];
      const match = list.find((h) => h.item.kind === item.kind && h.item.id === item.id && (isTv ? h.season === season && h.episode === episode : true));
      if (match && match.time > 10) resumeAt.current = match.time;
    } catch { /* fără istoric */ }
  }, [profileId, item.kind, item.id, season, episode, isTv]);

  const saveProgress = useCallback((force = false) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.currentTime) || video.currentTime <= 0) return;
    const now = Date.now();
    if (!force && now - progressSaved.current < 5000) return;
    progressSaved.current = now;
    try {
      const key = profileId === "default" ? "cadru-next.history" : `cadru.profile.${profileId}.cadru-next.history`;
      const list = JSON.parse(localStorage.getItem(key) || "[]") as Array<Record<string, unknown>>;
      const entryKey = historyKey(item, season, episode);
      const idOf = (h: Record<string, unknown>) => historyKey(h.item as { kind: MediaKind; id: number }, h.season as string | undefined, h.episode as string | undefined);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const completed = duration > 0 && video.currentTime >= duration - 45;
      const next = [
        { item, season: isTv ? season : undefined, episode: isTv ? episode : undefined, time: video.currentTime, duration, updated: now, completed, provider: source },
        ...list.filter((h) => idOf(h) !== entryKey),
      ].slice(0, 500);
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event("cadru-storage"));
    } catch { /* stocare indisponibilă */ }
  }, [profileId, item, season, episode, isTv, source]);

  const onLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (resumeAt.current && resumeAt.current < (video.duration || Infinity) - 30) {
      video.currentTime = resumeAt.current;
      resumeAt.current = null;
    }
    video.playbackRate = prefs.rate;
    if (props.autoplay) video.play().catch(() => undefined);
    if (prefs.language !== "auto" && hls.current) {
      const idx = hls.current.audioTracks.findIndex((t) => (t.lang || "").startsWith(prefs.language));
      if (idx >= 0) hls.current.audioTrack = idx;
    }
    setMediaState((prev) => ({ ...prev, duration: video.duration || 0 }));
  }, [prefs.rate, prefs.language, props.autoplay, hls]);

  const onTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setMediaState((prev) => ({ ...prev, time: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : prev.duration, buffered: video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0 }));
    saveProgress();
  }, [saveProgress]);

  const onEnded = useCallback(() => {
    saveProgress(true);
    if (prefs.autoNext && props.nextEpisodeHref) {
      let count = 8;
      setCountdown(count);
      const interval = window.setInterval(() => {
        count -= 1;
        if (count <= 0) {
          window.clearInterval(interval);
          window.location.assign(props.nextEpisodeHref as string);
        } else setCountdown(count);
      }, 1000);
    }
  }, [saveProgress, prefs.autoNext, props.nextEpisodeHref]);

  /* --------------------- Controale & UI --------------------- */

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!videoRef.current?.paused && menu === "none") setControlsVisible(false);
    }, 3200);
  }, [menu]);

  useEffect(() => { showControls(); }, [showControls, mediaState.playing, menu]);

  // Toast-urile (inclusiv mesajele de failover) se închid singure după 8 s
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 8000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Meniul deschis: derulează corpul meniului ca rândul activ să fie vizibil (centrat)
  useEffect(() => {
    if (menu === "none") return;
    const body = containerRef.current?.querySelector<HTMLElement>(".player-menu-body");
    const active = containerRef.current?.querySelector<HTMLElement>("[data-active='true']");
    if (!body || !active) return;
    const b = body.getBoundingClientRect();
    const r = active.getBoundingClientRect();
    body.scrollTop += r.top + r.height / 2 - (b.top + Math.min(b.height, r.height) / 2);
  }, [menu]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => undefined);
    else video.pause();
  }, []);

  const seekBy = useCallback((delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.min(Math.max(0, video.currentTime + delta), video.duration || Infinity);
    showControls();
  }, [showControls]);

  /* Fullscreen: element pe desktop/Android/iPad; pe iPhone Safari elementele
     nu suportă Fullscreen API, dar <video> are webkitEnterFullscreen (sursă
     proprie). Pe embed cu iPhone nu putem controla playerul providerului —
     spunem onest, nu afișăm un buton care nu face nimic. */
  const [supportsElementFs, setSupportsElementFs] = useState(true);
  useEffect(() => {
    setSupportsElementFs(document.fullscreenEnabled !== false || !!HTMLElement.prototype.requestFullscreen);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;
    const docU = document as unknown as { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void; webkitRequestFullscreen?: () => void };
    if (document.fullscreenElement || docU.webkitFullscreenElement) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else docU.webkitExitFullscreen?.();
      } catch { /* noop */ }
      return;
    }
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!supportsElementFs) {
      if (isNative && video?.webkitEnterFullscreen) { video.webkitEnterFullscreen(); return; }
      setToast("Fullscreen-ul embed-ului este controlat de playerul sursei.");
      return;
    }
    try {
      await container.requestFullscreen({ navigationUI: "hide" });
    } catch {
      const elU = container as unknown as { webkitRequestFullscreen?: () => void };
      if (elU.webkitRequestFullscreen) { try { elU.webkitRequestFullscreen(); } catch { /* noop */ } return; }
      if (isNative && video?.webkitEnterFullscreen) {
        try { video.webkitEnterFullscreen(); } catch { setToast("Fullscreen nu este disponibil pe acest dispozitiv."); }
        return;
      }
      setToast("Fullscreen nu este disponibil pe acest dispozitiv.");
    }
  }, [isNative, supportsElementFs]);

  const togglePip = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch { setToast("Picture-in-Picture nu este disponibil acum."); }
  }, []);

  const remotePrompt = useCallback(async () => {
    const video = videoRef.current as (HTMLVideoElement & { remote?: { prompt?: () => Promise<void> } }) | null;
    if (!video?.remote?.prompt) { setToast("Redarea pe alt dispozitiv nu este disponibilă."); return; }
    try { await video.remote.prompt(); } catch (err) {
      if (err instanceof DOMException && err.name !== "NotAllowedError") setToast("Redarea pe alt dispozitiv nu este disponibilă.");
    }
  }, []);

  useEffect(() => {
    const docU = document as unknown as { webkitFullscreenElement?: Element };
    const onChange = () => setIsFullscreen(!!(document.fullscreenElement || docU.webkitFullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  // iPhone: fullscreen pe <video> are evenimente proprii (webkitbegin/endfullscreen)
  useEffect(() => {
    if (!isNative) { setIsFullscreen(false); return; }
    const video = videoRef.current as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }) | null;
    if (!video) return;
    const onVidFs = () => {
      const showing = !!video.webkitDisplayingFullscreen;
      setIsFullscreen(showing);
      if (mirrorTrackRef.current) mirrorTrackRef.current.mode = showing ? "showing" : "hidden";
    };
    video.addEventListener("webkitbeginfullscreen", onVidFs);
    video.addEventListener("webkitendfullscreen", onVidFs);
    return () => {
      video.removeEventListener("webkitbeginfullscreen", onVidFs);
      video.removeEventListener("webkitendfullscreen", onVidFs);
    };
  }, [isNative, phase]);

  // Subtitrările noastre sunt overlay DOM — invizibile în fullscreen-ul nativ iOS.
  // Oglindim indiciile într-un TextTrack real al video-ului; sistemul îl randează
  // doar când track-ul e „showing" (activat doar în fullscreen nativ), deci fără
  // dublă afișare în modul normal.
  const mirrorTrackRef = useRef<TextTrack | null>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof video.addTextTrack !== "function") return;
    if (mirrorTrackRef.current) {
      try { (video.textTracks as unknown as { removeTrack: (t: TextTrack) => void }).removeTrack(mirrorTrackRef.current); } catch { /* noop */ }
      mirrorTrackRef.current = null;
    }
    if (!cues.length || !activeCaption) return;
    try {
      const track = video.addTextTrack("subtitles", (activeCaption.label || "Subtitrări").slice(0, 60), "ro");
      track.mode = "hidden";
      for (const cue of cues.slice(0, 2500)) {
        try { track.addCue(new VTTCue(cue.start, cue.end, cue.text)); } catch { /* indice invalid */ }
      }
      mirrorTrackRef.current = track;
    } catch { /* TextTrack indisponibil */ }
  }, [cues, activeCaption, phase]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onEnter = () => setPipActive(true);
    const onLeave = () => setPipActive(false);
    video.addEventListener("enterpictureinpicture", onEnter);
    video.addEventListener("leavepictureinpicture", onLeave);
    return () => { video.removeEventListener("enterpictureinpicture", onEnter); video.removeEventListener("leavepictureinpicture", onLeave); };
  }, []);

  const onKeydown = useCallback((event: React.KeyboardEvent) => {
    // Tastele telecomenzilor TV (webOS 461, Tizen 10009, taste media)
    const tvKey = normalizeTvKey(event);
    if (tvKey === "back") {
      if (menu !== "none") {
        event.stopPropagation();
        event.preventDefault();
        setMenu("none");
      }
      return; // fără meniu → navigarea globală (history.back)
    }
    if (menu !== "none") return; // meniurile gestionează tastele
    const video = videoRef.current;
    if (!video) return;
    if (tvKey === "play") { event.preventDefault(); togglePlay(); showControls(); return; }
    if (tvKey === "pause") { event.preventDefault(); if (!video.paused) togglePlay(); showControls(); return; }
    if (tvKey === "stop") { event.preventDefault(); if (!video.paused) togglePlay(); showControls(); return; }
    if (tvKey === "ff") { event.preventDefault(); seekBy(prefs.seekSeconds); showControls(); return; }
    if (tvKey === "rew") { event.preventDefault(); seekBy(-prefs.seekSeconds); showControls(); return; }
    switch (event.key) {
      case " ": case "k": case "K": event.preventDefault(); togglePlay(); break;
      case "ArrowLeft": case "j": case "J": event.preventDefault(); seekBy(-prefs.seekSeconds); break;
      case "ArrowRight": case "l": case "L": event.preventDefault(); seekBy(prefs.seekSeconds); break;
      case "ArrowUp": event.preventDefault(); video.volume = Math.min(1, video.volume + 0.1); break;
      case "ArrowDown": event.preventDefault(); video.volume = Math.max(0, video.volume - 0.1); break;
      case "m": case "M": event.preventDefault(); video.muted = !video.muted; break;
      case "f": case "F": event.preventDefault(); toggleFullscreen(); break;
      case "p": case "P": event.preventDefault(); togglePip(); break;
      default: break;
    }
    showControls();
  }, [menu, togglePlay, seekBy, prefs.seekSeconds, toggleFullscreen, togglePip, showControls]);

  /* --------------------- Episoade (meniu) --------------------- */

  const loadSeason = useCallback(async (seasonNumber: string) => {
    setActiveSeason(seasonNumber);
    try {
      const res = await fetch(`/api/tmdb/tv/${item.id}/season/${seasonNumber}?language=ro-RO`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { episodes?: { episode_number: number; name: string; air_date: string; still_path: string | null; overview: string }[] };
      setEpisodes((data.episodes || []).map((e) => ({ number: e.episode_number, name: e.name, air_date: e.air_date, still_path: e.still_path, overview: e.overview })));
    } catch {
      setToast("Episoadele sezonului nu au putut fi încărcate.");
    }
  }, [item.id]);

  const gotoEpisode = useCallback((s: string, e: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("s", s);
    url.searchParams.set("e", e);
    window.location.assign(url.toString());
  }, []);

  const watchedEpisodes = useMemo(() => {
    try {
      const key = profileId === "default" ? "cadru-next.history" : `cadru.profile.${profileId}.cadru-next.history`;
      const list = JSON.parse(localStorage.getItem(key) || "[]") as { item: { kind: string; id: number }; season?: string; episode?: string; time: number; duration: number }[];
      return new Set(list.filter((h) => h.item.kind === "tv" && h.item.id === item.id && h.duration > 0 && h.time >= h.duration - 60).map((h) => `${h.season}:${h.episode}`));
    } catch { return new Set<string>(); }
  }, [profileId, item.id, menu]);

  /* --------------------- Surse --------------------- */

  const switchSource = useCallback(async (target: string) => {
    setMenu("none");
    if (target === "vidora") {
      if (source === "wing" && nativeProvider === "vidora") return;
      setFailedSources((prev) => { const next = new Set(prev); next.delete("wing"); return next; });
      setSource("wing");
      setNativeProvider("vidora");
      const ok = await resolveWing("vidora");
      if (!ok) {
        const failed = new Set(failedSources).add("vidora");
        setFailedSources(failed);
        setPhase("error");
        setStatusMessage("VidSpark nu are acest titlu. Alege o altă sursă din meniul Surse.");
      }
      return;
    }
    if (target === source && !(target === "wing" && nativeProvider === "vidora")) return;
    setFailedSources((prev) => { const next = new Set(prev); next.delete(target); return next; });
    if (target === "wing" || target === "direct") {
      setSource(target);
      setNativeProvider("auto");
      const ok = await resolveWing();
      if (!ok) {
        const failed = new Set(failedSources).add("wing");
        setFailedSources(failed);
        setPhase("error");
        setStatusMessage("Serverele Wing nu au răspuns. Alege un player embed din Surse.");
      }
    } else {
      switchToEmbed(target, false);
    }
  }, [source, nativeProvider, resolveWing, failedSources, switchToEmbed]);

  /* --------------------- Randare --------------------- */

  const embedUrl = useMemo(
    () => (phase === "embed" ? buildEmbedUrl(source, item.kind, String(item.id), season, episode) : null),
    [phase, source, item.kind, item.id, season, episode]
  );

  const volumeIcon = mediaState.muted || mediaState.volume === 0 ? VolumeX : mediaState.volume < 0.5 ? Volume1 : Volume2;
  const VolumeIcon = volumeIcon;
  const hasLevels = levels.length > 1;
  const showDownload = (resolveInfo?.streams?.[0]?.format === "mp4");

  const controlButtons = (key: string) => prefs.controls.includes(key);

  /* Bara Apple TV: în faza embed iframe-ul are propriile controale — bara noastră
     se arată doar la atingere/tastatură (3,2 s) și se ascunde singură, ca să nu
     se suprapună dublu peste UI-ul embed-ului. Timeline-ul (0:00/0:00) se
     ascunde complet pe embed: nu avem acces la poziția reală din iframe. */
  const barVisible = menu !== "none" || (isNative ? controlsVisible || !mediaState.playing : controlsVisible);

  // Timeout 25 s pe iframe-ul embed → failover la următorul embed (comportament original).
  // Dacă iframe-ul a declanșat „load" (pagina providerului a ajuns), nu comutăm automat
  // — nu putem ști ce se întâmplă înăuntru (cross-origin) și nu vrem să întrerupem o
  // redare care poate merge; în schimb, oferim butonul manual „Schimbă sursa".
  const embedLoadedRef = useRef(false);
  const [embedStale, setEmbedStale] = useState(false);
  useEffect(() => {
    if (phase !== "embed" || !embedUrl) return;
    embedLoadedRef.current = false;
    setEmbedStale(false);
    const timer = window.setTimeout(() => {
      setEmbedStale(true);
      if (embedLoadedRef.current) return;
      telemetry("embed_timeout", 1);
      const failed = new Set(failedSources).add(source);
      setFailedSources(failed);
      if (prefs.embedFailover) {
        const next = nextEmbedAfter(source, failed, prefs.embedOrder);
        if (next) switchToEmbed(next, true, presentServer(source).alias);
        else { setPhase("error"); setStatusMessage("Nicio sursă disponibilă pentru acest titlu."); }
      } else {
        setPhase("timeout");
        setStatusMessage(`${presentServer(source).alias} nu a răspuns în timp util.`);
      }
    }, 25000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, embedUrl]);

  const manualEmbedFailover = useCallback(() => {
    const failed = new Set(failedSources).add(source);
    setFailedSources(failed);
    const next = nextEmbedAfter(source, failed, prefs.embedOrder);
    if (next) {
      setToast(`Sursă schimbată: ${presentServer(next).alias}.`);
      switchToEmbed(next, false);
    } else {
      setPhase("error");
      setStatusMessage("Nicio sursă disponibilă pentru acest titlu.");
    }
  }, [source, failedSources, prefs.embedOrder, switchToEmbed]);

  return (
    <div
      ref={containerRef}
      className={`cinema-player ${controlsVisible || (isNative && mediaState.playing === false) ? "" : "hide-cursor"}`}
      onKeyDown={onKeydown}
      onMouseMove={showControls}
      onTouchStart={showControls}
      tabIndex={-1}
      data-tv-focus
      aria-label={`Player ${title}`}
    >
      {/* Scenă video / embed */}
      {phase === "embed" && embedUrl ? (
        <>
          <iframe
            ref={iframeRef}
            src={embedUrl}
            title={title}
            className="player-embed"
            allowFullScreen
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="origin"
            onLoad={() => { embedLoadedRef.current = true; }}
          />
          {embedStale && (
            <button type="button" className="embed-retry-chip" onClick={manualEmbedFailover} data-tv-focus>
              <RefreshCw size={13} aria-hidden /> Nu se încarcă? Schimbă sursa
            </button>
          )}
        </>
      ) : (
        <>
          <video
            ref={videoRef}
            className="player-video"
            poster={props.poster || props.backdrop || undefined}
            playsInline
            preload="metadata"
            onLoadedMetadata={onLoadedMetadata}
            onTimeUpdate={onTimeUpdate}
            onPlay={() => setMediaState((p) => ({ ...p, playing: true }))}
            onPause={() => { setMediaState((p) => ({ ...p, playing: false })); saveProgress(true); }}
            onVolumeChange={() => { const v = videoRef.current; if (v) setMediaState((p) => ({ ...p, volume: v.volume, muted: v.muted })); }}
            onRateChange={() => { const v = videoRef.current; if (v) setMediaState((p) => ({ ...p, rate: v.playbackRate })); }}
            onEnded={onEnded}
            onWaiting={() => setPhase((p) => (p === "playing" ? "loading" : p))}
            onPlaying={() => { setPhase("playing"); setStatusMessage(""); }}
            onCanPlay={() => {
              setStatusMessage((current) => (current.startsWith("Se verifică") ? "" : current));
              const v = videoRef.current;
              if (v && prefs.startMuted) v.muted = true;
              if (v && isTv && sitePrefs.autoSkipIntro && streamUrl && !introSkippedForRef.current.has(streamUrl)) {
                introSkippedForRef.current.add(streamUrl);
                if (v.currentTime < 90) {
                  v.currentTime = 95;
                  setToast("Intro-ul a fost sărit automat (Setări → Redare).");
                }
              }
              if (v && prefs.autoPlay && streamUrl && !autoPlayedForRef.current.has(streamUrl)) {
                autoPlayedForRef.current.add(streamUrl);
                v.play().catch(() => {
                  v.muted = true;
                  v.play().catch(() => undefined);
                  setToast("Redarea automată a pornit fără sunet (politica browserului).");
                });
              }
            }}
            onClick={togglePlay}
            onDoubleClick={toggleFullscreen}
          />
          {/* Overlay subtitrări */}
          <SubtitleOverlay
            cues={cues}
            currentTime={mediaState.time}
            offset={captionTotalOffset}
            driftPerHour={syncDrift}
            size={prefs.captionSize}
            color={prefs.captionColor}
            background={prefs.captionBackground}
            font={CAPTION_FONTS[prefs.captionFont]}
            glow={prefs.captionGlow}
            position={prefs.captionPosition}
          />
        </>
      )}

      {/* Stări de încărcare / eroare */}
      {(phase === "resolving" || phase === "loading" || phase === "timeout" || phase === "error") && (
        <div className="player-status">
          {phase === "error" ? (
            <div className="player-status-error">
              <WifiOff size={28} aria-hidden />
              <p>{statusMessage || "Redarea nu a putut porni."}</p>
              <div className="player-status-actions">
                <button type="button" className="btn primary" onClick={() => switchSource(source)} data-tv-focus>Reîncearcă</button>
                <button type="button" className="btn ghost" onClick={() => setMenu("servers")} data-tv-focus>Alege altă sursă</button>
              </div>
            </div>
          ) : (
            <div className="player-status-loading" role="status">
              <span className="player-spinner" aria-hidden />
              <p>{statusMessage || "Se încarcă…"}</p>
            </div>
          )}
        </div>
      )}

      {!online && <div className="player-offline">Fără conexiune la internet.</div>}

      {/* Mesaj toast (Sincronizare, notice) */}
      {toast ? (
        <div className="player-toast" role="status">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast("")} aria-label="Închide mesajul"><Check size={14} /></button>
        </div>
      ) : null}

      {/* Countdown episodul următor */}
      {countdown !== null && props.nextEpisodeHref ? (
        <div className="player-next" data-tv-escape="true">
          <p>Episodul următor în {countdown} s</p>
          <div className="hero-actions">
            <button type="button" className="btn primary" onClick={() => window.location.assign(props.nextEpisodeHref as string)} data-tv-focus>Redă acum</button>
            <button type="button" className="btn ghost" onClick={() => setCountdown(null)} data-tv-focus>Anulează</button>
          </div>
        </div>
      ) : null}

      {/* Meniuri (ancorate în player) */}
      {menu !== "none" && (
        <div
          className="player-menus-layer"
          onClick={(event) => { if (event.target === event.currentTarget) setMenu("none"); }}
        >
          {menu === "servers" && (
            <PlayerMenu title="Surse" onClose={() => setMenu("none")}>
              <MenuSection label="Nativ">
                <MenuRow active={source === "wing" && resolveInfo?.server !== "vidora"} onClick={() => switchSource("wing")} hint={resolveInfo?.server && resolveInfo.server !== "vidora" ? `Server ${resolveInfo.server}` : undefined}>
                  <span className="menu-alias">Wing</span>
                  <span className="menu-sub">Stream nativ · subtitrări integrate {resolveInfo?.streams?.length && resolveInfo.server !== "vidora" ? "" : "· indisponibil momentan"}</span>
                </MenuRow>
                <MenuRow active={source === "wing" && resolveInfo?.server === "vidora"} onClick={() => switchSource("vidora")} hint={resolveInfo?.server === "vidora" ? "Activ" : undefined}>
                  <span className="menu-alias">VidSpark <span className="menu-lang-badge">RO</span></span>
                  <span className="menu-sub">MoviesAPI · stream nativ cu subtitrări {source === "wing" && resolveInfo?.server === "vidora" ? "" : "· încearcă dacă Wing nu are titlul"}</span>
                </MenuRow>
              </MenuSection>
              <MenuSection label="Playeruri embed">
                {[...SERVER_SOURCES.map((s) => s.id), "vidking"].map((id) => {
                  const present = presentServer(id);
                  return (
                    <MenuRow key={id} active={source === id} onClick={() => switchSource(id)}>
                      <span className="menu-alias">{present.alias} · {present.variants.length} {present.variants.length === 1 ? "sursă" : "surse"}</span>
                      <span className="menu-sub">{present.realName}</span>
                    </MenuRow>
                  );
                })}
              </MenuSection>
              {phase === "embed" && (
                <p className="menu-note">Pentru sursele embed, comenzile directoare rămân în playerul furnizorului. Comenzile CADRU active: Surse, Episoade, Următorul episod.</p>
              )}
            </PlayerMenu>
          )}

          {menu === "subtitles" && (
            <PlayerMenu title="Subtitrări" onClose={() => setMenu("none")} wide>
              {phase === "embed" && <p className="menu-note">Pe playerurile embed subtitrările le oferă furnizorul. Pentru subtitrări RO garantate, comută pe o sursă nativă (Wing sau VidSpark) din meniul Surse.</p>}
              <MenuSection label="Recomandată">
                <MenuRow active={activeCaption?.lang === "ro"} onClick={() => { const ro = allCaptions.find((c) => c.lang === "ro"); if (ro) chooseCaption(ro); else searchSubtitles(); }}>
                  <span className="menu-alias">Română <span className="menu-lang-badge">RO</span></span>
                  <span className="menu-sub">{searching ? "Se caută…" : (() => { const n = allCaptions.filter((c) => c.lang === "ro").length; const s = roSourceNames(allCaptions).length; return `${n} ${n === 1 ? "versiune" : "versiuni"} · ${s} ${s === 1 ? "sursă" : "surse"} distincte`; })()}</span>
                </MenuRow>
              </MenuSection>
              <MenuSection label="Română — alte versiuni">
                {allCaptions.filter((c) => c.lang === "ro").slice(0, 8).map((c) => (
                  <MenuRow key={c.url} active={activeCaption?.url === c.url} onClick={() => chooseCaption(c)}>{c.label}</MenuRow>
                ))}
                {!allCaptions.some((c) => c.lang === "ro") && <p className="menu-note">Nicio subtitrare română încă. Sunt consultate: OpenSubtitles v3 + subs5, track-urile native Wing/VidSpark; apasă „Caută subtitrări” pentru reîncercare.</p>}
              </MenuSection>
              <MenuSection label="English">
                {allCaptions.filter((c) => c.lang === "en").slice(0, 8).map((c) => (
                  <MenuRow key={c.url} active={activeCaption?.url === c.url} onClick={() => chooseCaption(c)}>{c.label}</MenuRow>
                ))}
              </MenuSection>
              {allCaptions.some((c) => c.lang !== "ro" && c.lang !== "en") && (
                <MenuSection label="Alte limbi">
                  {allCaptions.filter((c) => c.lang !== "ro" && c.lang !== "en").slice(0, 10).map((c) => (
                    <MenuRow key={c.url} active={activeCaption?.url === c.url} onClick={() => chooseCaption(c)}>{c.label}</MenuRow>
                  ))}
                </MenuSection>
              )}
              <MenuSection label="Acțiuni">
                <MenuRow onClick={searchSubtitles} hint={searching ? "…" : undefined}>
                  <span className="menu-alias">Caută subtitrări</span>
                  <span className="menu-sub">{searchNote || "Agregare din toate sursele configurate"}</span>
                </MenuRow>
                <label className="menu-row upload">
                  <Upload size={14} aria-hidden />
                  <span className="menu-row-label">Încarcă subtitrare (SRT / VTT)</span>
                  <input type="file" accept=".srt,.vtt,text/vtt" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setMenu("none"); uploadSubtitle(f); } }} />
                </label>
                <button type="button" className="btn primary sync-button" onClick={runSync} disabled={syncState?.running || !cues.length} data-tv-focus>
                  <AudioWaveform size={15} aria-hidden />
                  {syncState?.running ? "Se sincronizează…" : "Sync to Audio — un click"}
                </button>
                {!cues.length && <p className="menu-note">Activează întâi o subtitrare, apoi apasă butonul.</p>}
                <MenuRow onClick={() => setMenu("sync")} hint="Ajustare fină" hintLabel="Deschide panoul de sincronizare">
                  <span className="menu-alias">Ajustare fină / manuală</span>
                  <span className="menu-sub">Offset în secunde, „replica auzită”, drift</span>
                </MenuRow>
                <MenuRow onClick={() => setMenu("captions")} hint="Aspect" hintLabel="Setări aspect subtitrări">
                  <span className="menu-alias">Aspect subtitrări</span>
                  <span className="menu-sub">Mărime, culoare, fundal, poziție</span>
                </MenuRow>
                <MenuRow active={!activeCaption} onClick={() => chooseCaption(null)}>
                  <span className="menu-alias">Dezactivate</span>
                  <span className="menu-sub">Ascunde subtitrările</span>
                </MenuRow>
              </MenuSection>
            </PlayerMenu>
          )}

          {menu === "sync" && (
            <PlayerMenu title="Sync to Audio" onClose={() => setMenu("none")} wide>
              <div className="sync-panel">
                <button type="button" className="btn primary sync-button" onClick={runSync} disabled={syncState?.running || !cues.length} data-tv-focus>
                  <AudioWaveform size={16} aria-hidden />
                  {syncState?.running ? (syncState.strategy === "audio" ? "Analiză audio…" : "Se sincronizează…") : "Sincronizează automat"}
                </button>
                {syncState?.running && syncState.strategy === "audio" && (
                  <div className="sync-progress" aria-live="polite">
                    <div className="sync-progress-bar"><span style={{ width: `${Math.round(syncState.progress * 100)}%` }} /></div>
                    <span className="menu-sub">{syncState.message}</span>
                  </div>
                )}
                {!cues.length && <p className="menu-note">Încarcă mai întâi o subtitrare pentru sincronizare.</p>}
                <div className="sync-offset-display" aria-live="polite">
                  <span>Offset activ: <strong>{captionTotalOffset > 0 ? "+" : captionTotalOffset < 0 ? "−" : ""}{Math.abs(captionTotalOffset).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} s</strong></span>
                  {syncDrift !== 0 && <span className="menu-sub">Drift: {syncDrift > 0 ? "+" : "−"}{Math.abs(syncDrift).toLocaleString("ro-RO", { maximumFractionDigits: 2 })} s/oră</span>}
                  {syncMemoryNote && <span className="menu-sub">{syncMemoryNote}</span>}
                </div>
                <div className="sync-nudge" role="group" aria-label="Ajustare manuală">
                  <button type="button" onClick={() => manualAdjust(-5)} data-tv-focus>−5 s</button>
                  <button type="button" onClick={() => manualAdjust(-1)} data-tv-focus>−1 s</button>
                  <button type="button" onClick={() => manualAdjust(-0.1)} data-tv-focus>−0,1 s</button>
                  <button type="button" onClick={resetSync} data-tv-focus><RotateCcw size={13} aria-hidden /> Reset</button>
                  <button type="button" onClick={() => manualAdjust(0.1)} data-tv-focus>+0,1 s</button>
                  <button type="button" onClick={() => manualAdjust(1)} data-tv-focus>+1 s</button>
                  <button type="button" onClick={() => manualAdjust(5)} data-tv-focus>+5 s</button>
                </div>
                <MenuRow onClick={() => setMenu("heard")} hint="Replica auzită">
                  <span className="menu-alias">Sincronizează cu replica auzită</span>
                  <span className="menu-sub">Găsește replica în subtitrare și apasă pe ea la începutul audio</span>
                </MenuRow>
                <p className="menu-note">
                  Strategia automată: 1) referință sincronizată pentru versiunea ta (potrivire textuală cu subtitrările integrate);
                  2) analiza audio VAD pentru sursele native; 3) ajustarea manuală. Offsetul se memorează per versiune.
                </p>
              </div>
            </PlayerMenu>
          )}

          {menu === "heard" && (
            <PlayerMenu title="Sincronizează cu replica auzită" onClose={() => setMenu("none")} wide>
              <label className="menu-search">
                Caută o replică
                <input value={cueQuery} onChange={(e) => setCueQuery(e.target.value)} maxLength={120} placeholder="Primele cuvinte din replică…" />
              </label>
              <div className="cue-results">
                {filteredCues.map((cue, i) => (
                  <MenuRow key={i} onClick={() => heardCue(cue)}>{cue.text}</MenuRow>
                ))}
                {cueQuery.length >= 2 && !filteredCues.length && <p className="menu-note">Nicio replică găsită în track-ul încărcat.</p>}
              </div>
            </PlayerMenu>
          )}

          {menu === "episodes" && isTv && (
            <PlayerMenu title="Episoade" onClose={() => setMenu("none")} wide>
              {props.seasons.length > 1 && (
                <div className="season-tabs" role="tablist">
                  {props.seasons.map((s) => (
                    <button
                      key={s.season_number}
                      type="button"
                      role="tab"
                      aria-selected={String(s.season_number) === activeSeason}
                      className={`season-tab ${String(s.season_number) === activeSeason ? "active" : ""}`}
                      onClick={() => loadSeason(String(s.season_number))}
                      data-tv-focus
                    >
                      {s.name.replace("Sezonul", "S")}
                    </button>
                  ))}
                </div>
              )}
              <div className={sitePrefs.episodeViewStyle === "grid" ? "episode-grid" : "episode-list"}>
                {episodes.map((e) => {
                  const isCurrent = String(e.number) === episode && activeSeason === season;
                  const watched = watchedEpisodes.has(`${activeSeason}:${e.number}`);
                  const hidden = sitePrefs.spoilerFree && !watched && !isCurrent;
                  if (sitePrefs.episodeViewStyle === "grid") {
                    return (
                      <button
                        key={e.number}
                        type="button"
                        className={`episode-card ${isCurrent ? "current" : ""} ${watched ? "seen" : ""}`}
                        onClick={() => { if (!isCurrent) gotoEpisode(activeSeason, String(e.number)); }}
                        data-tv-focus
                        aria-label={`Episodul ${e.number}${hidden ? "" : `: ${e.name}`}`}
                      >
                        {e.still_path && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`https://image.tmdb.org/t/p/w300${e.still_path}`} alt="" loading="lazy" />
                        )}
                        <span className="episode-card-num">E{e.number}{watched ? " · văzut" : ""}</span>
                        <span className={`episode-card-name ${hidden ? "spoiler-hidden" : ""}`}>{hidden ? "Titlu ascuns (fără spoilere)" : e.name}</span>
                      </button>
                    );
                  }
                  return (
                    <MenuRow
                      key={e.number}
                      active={isCurrent}
                      onClick={() => { if (!isCurrent) gotoEpisode(activeSeason, String(e.number)); }}
                      hint={watched ? "văzut" : undefined}
                    >
                      <span className="menu-alias">{e.number}. <span className={hidden ? "spoiler-hidden" : ""}>{hidden ? "Titlu ascuns" : e.name}</span></span>
                      {isCurrent && <span className="menu-sub">episodul curent</span>}
                    </MenuRow>
                  );
                })}
                {!episodes.length && <p className="menu-note">Se încarcă episoadele…</p>}
              </div>
            </PlayerMenu>
          )}

          {menu === "settings" && (
            <PlayerMenu title="Setări" onClose={() => setMenu("none")} wide>
              <div className="settings-tabs" role="tablist" aria-label="Categorii setări">
                {([["redare", "Redare"], ["video", "Video"], ["audio", "Audio"], ["subtitrari", "Subtitrări"], ["avansat", "Avansat"]] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={settingsTab === id}
                    className={`settings-tab ${settingsTab === id ? "active" : ""}`}
                    onClick={() => setSettingsTab(id)}
                    data-tv-focus
                  >
                    {label}
                  </button>
                ))}
              </div>

              {settingsTab === "redare" && (
                <>
                  <MenuSection label="Comportament la redare">
                    <MenuRow active={prefs.autoPlay} onClick={() => updateSettings({ autoPlay: !prefs.autoPlay })} hint={prefs.autoPlay ? "pornit" : "oprit"}>
                      <span className="menu-alias">Redare automată la încărcare</span>
                      <span className="menu-sub">Streamul pornește singur (cu sunetul oprit dacă browserul nu permite)</span>
                    </MenuRow>
                    <MenuRow active={prefs.autoNext} onClick={() => updateSettings({ autoNext: !prefs.autoNext })} hint={prefs.autoNext ? "pornit" : "oprit"}>
                      <span className="menu-alias">Trecere automată la episodul următor</span>
                      <span className="menu-sub">La final deschide episodul următor cu numărătoare</span>
                    </MenuRow>
                    <MenuRow active={prefs.loop} onClick={() => updateSettings({ loop: !prefs.loop })} hint={prefs.loop ? "pornit" : "oprit"}>
                      <span className="menu-alias">Buclă (repetă la infinit)</span>
                    </MenuRow>
                    <MenuRow active={prefs.startMuted} onClick={() => updateSettings({ startMuted: !prefs.startMuted })} hint={prefs.startMuted ? "pornit" : "oprit"}>
                      <span className="menu-alias">Pornire fără sunet</span>
                    </MenuRow>
                  </MenuSection>
                  <MenuSection label="Pas de salt (săgeți și butoane)">
                    <div className="settings-chips">
                      {[5, 10, 15, 20, 30, 60].map((sec) => (
                        <button key={sec} type="button" className={`settings-chip ${prefs.seekSeconds === sec ? "active" : ""}`} onClick={() => updateSettings({ seekSeconds: sec as PlayerSettings["seekSeconds"] })} data-tv-focus>
                          ± {sec} s
                        </button>
                      ))}
                    </div>
                  </MenuSection>
                </>
              )}

              {settingsTab === "video" && (
                <>
                  <MenuSection label="Calitate video">
                    {!hasLevels && <p className="menu-note">Acest stream nu oferă selecție de calitate (redare automată).</p>}
                    {hasLevels && (
                      <div className="settings-chips">
                        <button type="button" className={`settings-chip ${quality === "auto" ? "active" : ""}`} onClick={() => { applyQuality(hls.current, "auto", setQuality); setMenu("none"); }} data-tv-focus>
                          Automat
                        </button>
                        {levels.filter((l) => l.height > 0).sort((a, b) => b.height - a.height).map((l) => (
                          <button key={l.bitrate} type="button" className={`settings-chip ${quality === String(l.height) ? "active" : ""}`} onClick={() => { applyQuality(hls.current, String(l.height), setQuality); setMenu("none"); }} data-tv-focus>
                            {l.height}p
                          </button>
                        ))}
                      </div>
                    )}
                  </MenuSection>
                  <MenuSection label="Viteză de redare">
                    <div className="settings-chips">
                      {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                        <button key={rate} type="button" className={`settings-chip ${mediaState.rate === rate ? "active" : ""}`} onClick={() => { const v = videoRef.current; if (v) { v.playbackRate = rate; updateSettings({ rate: rate as PlayerSettings["rate"] }); } }} data-tv-focus>
                          {rate === 1 ? "Normală" : rate.toLocaleString("ro-RO") + "×"}
                        </button>
                      ))}
                    </div>
                    <p className="menu-note">Viteza se memorează și se aplică automat la următoarele episoade.</p>
                  </MenuSection>
                </>
              )}

              {settingsTab === "audio" && (
                <>
                  <MenuSection label="Volum">
                    <div className="settings-volume">
                      <button type="button" className={`settings-chip ${mediaState.muted ? "" : "active"}`} onClick={() => { const v = videoRef.current; if (v) v.muted = !v.muted; }} data-tv-focus aria-label="Comută sunetul">
                        {mediaState.muted ? "Fără sunet" : "Cu sunet"}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={mediaState.muted ? 0 : mediaState.volume}
                        aria-label="Nivel volum"
                        onChange={(e) => { const v = videoRef.current; if (v) { v.volume = Number(e.target.value); v.muted = Number(e.target.value) === 0; } }}
                        data-tv-focus
                      />
                      <span className="menu-sub">{Math.round((mediaState.muted ? 0 : mediaState.volume) * 100)}%</span>
                    </div>
                  </MenuSection>
                  <MenuSection label="Pistă audio">
                    {!audioTracks.length && <p className="menu-note">Acest stream nu are piste audio alternative.</p>}
                    {audioTracks.map((t) => (
                      <MenuRow key={t.id} active={audioTrack === t.id} onClick={() => { if (hls.current) { hls.current.audioTrack = t.id; setAudioTrack(t.id); } }}>
                        <span className="menu-alias">{t.name}</span>
                        {t.lang && <span className="menu-sub">{t.lang}</span>}
                      </MenuRow>
                    ))}
                  </MenuSection>
                </>
              )}

              {settingsTab === "subtitrari" && (
                <>
                  <MenuSection label="Sync to Audio">
                    <button type="button" className="btn primary sync-button" onClick={runSync} disabled={syncState?.running || !cues.length} data-tv-focus>
                      <AudioWaveform size={15} aria-hidden />
                      {syncState?.running ? "Se sincronizează…" : "Sincronizare automată (un click)"}
                    </button>
                    {!cues.length && <p className="menu-note">Activează întâi o subtitrare din meniul Subtitrări.</p>}
                    <MenuRow onClick={() => setMenu("sync")} hint="panou complet" hintLabel="Deschide">
                      <span className="menu-alias">Ajustare fină / manuală</span>
                      <span className="menu-sub">Offset în secunde, „replica auzită”, drift</span>
                    </MenuRow>
                  </MenuSection>
                  <MenuSection label="Aspect">
                    <div className="settings-chips">
                      {[75, 100, 125, 150, 200].map((size) => (
                        <button key={size} type="button" className={`settings-chip ${prefs.captionSize === size ? "active" : ""}`} onClick={() => updateSettings({ captionSize: size as PlayerSettings["captionSize"] })} data-tv-focus>
                          {size}%
                        </button>
                      ))}
                    </div>
                    <div className="settings-chips">
                      {Object.keys(CAPTION_COLORS).map((color) => (
                        <button key={color} type="button" className={`settings-chip ${prefs.captionColor === color ? "active" : ""}`} onClick={() => updateSettings({ captionColor: color as PlayerSettings["captionColor"] })} data-tv-focus>
                          <span className="caption-swatch" style={{ background: CAPTION_COLORS[color] }} aria-hidden /> {colorLabel(color)}
                        </button>
                      ))}
                    </div>
                    <div className="settings-chips">
                      {(["dark", "clear", "solid"] as const).map((bg) => (
                        <button key={bg} type="button" className={`settings-chip ${prefs.captionBackground === bg ? "active" : ""}`} onClick={() => updateSettings({ captionBackground: bg })} data-tv-focus>
                          {bg === "dark" ? "Fundal întunecat" : bg === "clear" ? "Transparent" : "Fundal plin"}
                        </button>
                      ))}
                    </div>
                    <div className="settings-chips">
                      {(["bottom", "middle", "top"] as const).map((pos) => (
                        <button key={pos} type="button" className={`settings-chip ${prefs.captionPosition === pos ? "active" : ""}`} onClick={() => updateSettings({ captionPosition: pos })} data-tv-focus>
                          {pos === "bottom" ? "Jos" : pos === "middle" ? "Mijloc" : "Sus"}
                        </button>
                      ))}
                    </div>
                  </MenuSection>
                  <MenuSection label="Offset general (peste sync)">
                    <div className="sync-nudge">
                      <button type="button" onClick={() => updateSettings({ captionOffset: Math.round((prefs.captionOffset - 0.5) * 10) / 10 })} data-tv-focus>−0,5 s</button>
                      <span className="menu-sub">{prefs.captionOffset.toLocaleString("ro-RO", { maximumFractionDigits: 1 })} s</span>
                      <button type="button" onClick={() => updateSettings({ captionOffset: Math.round((prefs.captionOffset + 0.5) * 10) / 10 })} data-tv-focus>+0,5 s</button>
                    </div>
                  </MenuSection>
                </>
              )}

              {settingsTab === "avansat" && (
                <>
                  <MenuSection label="Surse">
                    <MenuRow active={prefs.embedFailover} onClick={() => updateSettings({ embedFailover: !prefs.embedFailover })} hint={prefs.embedFailover ? "pornit" : "oprit"}>
                      <span className="menu-alias">Failover automat între surse</span>
                      <span className="menu-sub">Wing → VidSpark → embed-uri, la 25 s fără răspuns</span>
                    </MenuRow>
                  </MenuSection>
                  <MenuSection label="Subtitrări">
                    <MenuRow active={prefs.autoCaptions} onClick={() => updateSettings({ autoCaptions: !prefs.autoCaptions })} hint={prefs.autoCaptions ? "pornit" : "oprit"}>
                      <span className="menu-alias">Căutare automată a subtitrărilor</span>
                      <span className="menu-sub">Româna rămâne prioritară indiferent de această setare</span>
                    </MenuRow>
                    <MenuRow onClick={() => setMenu("captions")} hint="panou complet" hintLabel="Deschide">
                      <span className="menu-alias">Aspect complet subtitrări</span>
                      <span className="menu-sub">Font, contur (glow), offset separat</span>
                    </MenuRow>
                  </MenuSection>
                  <MenuSection label="Resetare">
                    <MenuRow onClick={() => { updateSettings(normalizePlayerSettings(null)); setToast("Setările playerului au fost resetate la valorile implicite."); }}>
                      <span className="menu-alias">Resetează setările la valorile implicite</span>
                      <span className="menu-sub">Calitate, viteză, subtitrări, comportament — totul revine la fabrică</span>
                    </MenuRow>
                  </MenuSection>
                </>
              )}
            </PlayerMenu>
          )}

          {menu === "quality" && (
            <PlayerMenu title="Calitate video" onClose={() => setMenu("quality")}>
              {!hasLevels && <p className="menu-note">Sursele disponibile nu oferă selecție de calitate (redare automată nativă).</p>}
              {hasLevels && (
                <>
                  <MenuRow active={quality === "auto"} onClick={() => { applyQuality(hls.current, "auto", setQuality); setMenu("none"); }}>
                    <span className="menu-alias">Automat</span>
                  </MenuRow>
                  {levels.filter((l) => l.height > 0).sort((a, b) => b.height - a.height).map((l) => (
                    <MenuRow key={l.bitrate} active={quality === String(l.height)} onClick={() => { applyQuality(hls.current, String(l.height), setQuality); setMenu("none"); }}>
                      <span className="menu-alias">{l.height}p</span>
                      <span className="menu-sub">{(l.bitrate / 1_000_000).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} Mb/s</span>
                    </MenuRow>
                  ))}
                </>
              )}
            </PlayerMenu>
          )}

          {menu === "audio" && (
            <PlayerMenu title="Pistă audio" onClose={() => setMenu("audio")}>
              {!audioTracks.length && <p className="menu-note">Acest stream nu are piste audio alternative.</p>}
              {audioTracks.map((t) => (
                <MenuRow key={t.id} active={audioTrack === t.id} onClick={() => { if (hls.current) { hls.current.audioTrack = t.id; setAudioTrack(t.id); setMenu("none"); } }}>
                  <span className="menu-alias">{t.name}</span>
                  {t.lang && <span className="menu-sub">{t.lang}</span>}
                </MenuRow>
              ))}
            </PlayerMenu>
          )}

          {menu === "rate" && (
            <PlayerMenu title="Viteză de redare" onClose={() => setMenu("rate")}>
              {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                <MenuRow key={rate} active={mediaState.rate === rate} onClick={() => { const v = videoRef.current; if (v) { v.playbackRate = rate; updateSettings({ rate: rate as PlayerSettings["rate"] }); } setMenu("none"); }}>
                  <span className="menu-alias">{rate === 1 ? "Normală" : rate.toLocaleString("ro-RO") + "×"}</span>
                </MenuRow>
              ))}
            </PlayerMenu>
          )}

          {menu === "captions" && (
            <PlayerMenu title="Aspect subtitrări" onClose={() => setMenu("captions")} wide>
              <MenuSection label="Mărime">
                {[75, 100, 125, 150, 200].map((size) => (
                  <MenuRow key={size} active={prefs.captionSize === size} onClick={() => updateSettings({ captionSize: size as PlayerSettings["captionSize"] })}>
                    <span className="menu-alias">{size}%</span>
                  </MenuRow>
                ))}
              </MenuSection>
              <MenuSection label="Culoare text">
                {Object.keys(CAPTION_COLORS).map((color) => (
                  <MenuRow key={color} active={prefs.captionColor === color} onClick={() => updateSettings({ captionColor: color as PlayerSettings["captionColor"] })}>
                    <span className="menu-alias">{colorLabel(color)}</span>
                    <span className="caption-swatch" style={{ background: CAPTION_COLORS[color] }} aria-hidden />
                  </MenuRow>
                ))}
              </MenuSection>
              <MenuSection label="Fundal">
                <MenuRow active={prefs.captionBackground === "dark"} onClick={() => updateSettings({ captionBackground: "dark" })}><span className="menu-alias">Întunecat</span></MenuRow>
                <MenuRow active={prefs.captionBackground === "clear"} onClick={() => updateSettings({ captionBackground: "clear" })}><span className="menu-alias">Transparent</span></MenuRow>
                <MenuRow active={prefs.captionBackground === "solid"} onClick={() => updateSettings({ captionBackground: "solid" })}><span className="menu-alias">Plin</span></MenuRow>
              </MenuSection>
              <MenuSection label="Poziție">
                <MenuRow active={prefs.captionPosition === "bottom"} onClick={() => updateSettings({ captionPosition: "bottom" })}><span className="menu-alias">Jos</span></MenuRow>
                <MenuRow active={prefs.captionPosition === "middle"} onClick={() => updateSettings({ captionPosition: "middle" })}><span className="menu-alias">Mijloc</span></MenuRow>
                <MenuRow active={prefs.captionPosition === "top"} onClick={() => updateSettings({ captionPosition: "top" })}><span className="menu-alias">Sus</span></MenuRow>
              </MenuSection>
              <MenuSection label="Font și efecte">
                <MenuRow active={prefs.captionFont === "clean"} onClick={() => updateSettings({ captionFont: "clean" })}><span className="menu-alias">Modern (system)</span></MenuRow>
                <MenuRow active={prefs.captionFont === "classic"} onClick={() => updateSettings({ captionFont: "classic" })}><span className="menu-alias">Clasic</span></MenuRow>
                <MenuRow active={prefs.captionFont === "rounded"} onClick={() => updateSettings({ captionFont: "rounded" })}><span className="menu-alias">Rotund</span></MenuRow>
                <MenuRow active={prefs.captionGlow} onClick={() => updateSettings({ captionGlow: !prefs.captionGlow })}><span className="menu-alias">Contur adaos (glow)</span></MenuRow>
              </MenuSection>
              <MenuSection label="Offset general">
                <div className="sync-nudge">
                  <button type="button" onClick={() => updateSettings({ captionOffset: Math.round((prefs.captionOffset - 0.5) * 10) / 10 })} data-tv-focus>−0,5 s</button>
                  <span className="menu-sub">{prefs.captionOffset.toLocaleString("ro-RO", { maximumFractionDigits: 1 })} s</span>
                  <button type="button" onClick={() => updateSettings({ captionOffset: Math.round((prefs.captionOffset + 0.5) * 10) / 10 })} data-tv-focus>+0,5 s</button>
                </div>
              </MenuSection>
            </PlayerMenu>
          )}
        </div>
      )}

      {/* Bara de controale Apple TV */}
      <div className={`control-bar ${barVisible ? "visible" : ""}`}>
        {isNative && (
        <div className="progress-row">
          <span className="time-label">{formatTimecode(mediaState.time)}</span>
          <div className="scrub-wrap">
            <div className="scrub">
              <div className="scrub-buffered" style={{ width: mediaState.duration ? `${(mediaState.buffered / mediaState.duration) * 100}%` : "0%" }} />
              <div className="scrub-played" style={{ width: mediaState.duration ? `${(mediaState.time / mediaState.duration) * 100}%` : "0%" }} />
            </div>
            <input
              type="range"
              min={0}
              max={mediaState.duration || 0}
              step={0.1}
              value={mediaState.time}
              aria-label="Poziția în timeline"
              onChange={(e) => { const v = videoRef.current; if (v) v.currentTime = Number(e.target.value); }}
              data-tv-focus
            />
          </div>
          <span className="time-label">{formatTimecode(mediaState.duration)}</span>
        </div>
        )}
        <div className="controls-row">
          <div className="controls-left">
            {controlButtons("play") && isNative && (
              <button type="button" className="ctrl" onClick={togglePlay} aria-label={mediaState.playing ? "Pauză" : "Redare"} data-tv-focus>
                {mediaState.playing ? <Pause size={22} /> : <Play size={22} />}
              </button>
            )}
            {controlButtons("rewind") && isNative && (
              <button type="button" className="ctrl" onClick={() => seekBy(-prefs.seekSeconds)} aria-label={`Înapoi ${prefs.seekSeconds} s`} data-tv-focus>
                <SkipBack size={19} /><span className="ctrl-seek">{prefs.seekSeconds}</span>
              </button>
            )}
            {controlButtons("forward") && isNative && (
              <button type="button" className="ctrl" onClick={() => seekBy(prefs.seekSeconds)} aria-label={`Înainte ${prefs.seekSeconds} s`} data-tv-focus>
                <SkipForward size={19} /><span className="ctrl-seek">{prefs.seekSeconds}</span>
              </button>
            )}
            {controlButtons("volume") && isNative && (
              <span className="volume-group">
                <button type="button" className="ctrl" onClick={() => { const v = videoRef.current; if (v) v.muted = !v.muted; }} aria-label="Mute" data-tv-focus>
                  <VolumeIcon size={19} />
                </button>
                <input
                  type="range" min={0} max={1} step={0.05} value={mediaState.muted ? 0 : mediaState.volume}
                  aria-label="Volum"
                  onChange={(e) => { const v = videoRef.current; if (v) { v.volume = Number(e.target.value); v.muted = Number(e.target.value) === 0; } }}
                  data-tv-focus
                />
              </span>
            )}
            {controlButtons("time") && isNative && <span className="time-inline">{formatTimecode(mediaState.time)} / {formatTimecode(mediaState.duration)}</span>}
          </div>
          <div className="controls-right">
            {controlButtons("episodes") && isTv && (
              <button type="button" className="ctrl" onClick={() => setMenu(menu === "episodes" ? "none" : "episodes")} aria-label="Episoade" data-tv-focus>
                <ListVideo size={19} />
              </button>
            )}
            {controlButtons("next") && props.nextEpisodeHref && (
              <button type="button" className="ctrl" onClick={() => window.location.assign(props.nextEpisodeHref as string)} aria-label="Episodul următor" title={props.nextEpisodeLabel || ""} data-tv-focus>
                <SkipForward size={19} /><Timer size={11} className="ctrl-badge" aria-hidden />
              </button>
            )}
            {controlButtons("servers") && (
              <button type="button" className="ctrl" onClick={() => setMenu(menu === "servers" ? "none" : "servers")} aria-label="Surse" data-tv-focus>
                <Server size={19} />
              </button>
            )}
            {controlButtons("subtitles") && isNative && (
              <button type="button" className="ctrl" onClick={() => setMenu(menu === "subtitles" ? "none" : "subtitles")} aria-label="Subtitrări" data-tv-focus>
                <SubtitlesIcon size={19} />
              </button>
            )}
            {controlButtons("remote") && isNative && (
              <button type="button" className="ctrl" onClick={remotePrompt} aria-label="Redare pe alt dispozitiv (AirPlay)" data-tv-focus>
                <Airplay size={19} />
              </button>
            )}
            {controlButtons("pip") && isNative && typeof document !== "undefined" && document.pictureInPictureEnabled && (
              <button type="button" className={`ctrl ${pipActive ? "active" : ""}`} onClick={togglePip} aria-label="Picture-in-Picture" data-tv-focus>
                <PictureInPicture2 size={19} />
              </button>
            )}
            {controlButtons("download") && showDownload && isNative && (
              <a className="ctrl" href={resolveInfo?.streams?.[0]?.url} download aria-label="Descarcă MP4" data-tv-focus>
                <Gauge size={19} />
              </a>
            )}
            {controlButtons("settings") && isNative && (
              <button type="button" className="ctrl" onClick={() => setMenu(menu === "settings" ? "none" : "settings")} aria-label="Setări" data-tv-focus>
                <Settings size={19} />
              </button>
            )}
            {controlButtons("fullscreen") && (isNative || supportsElementFs) && (
              <button type="button" className="ctrl" onClick={toggleFullscreen} aria-label="Ecran complet" data-tv-focus>
                {isFullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
              </button>
            )}
          </div>
        </div>
        <div className="player-meta">
          <MonitorPlay size={13} aria-hidden />
          <span>{title}{isTv ? ` · S${season} E${episode}` : ""} · {presentServer(source).alias}{isNative && resolveInfo?.server ? ` · ${resolveInfo.server}` : ""}</span>
        </div>
      </div>
    </div>
  );
}

/* --------------------------- Helpers --------------------------- */

function releaseOf(caption: CaptionOption | null): string {
  return caption?.label.replace(/^.*?(?= · )/, "").trim() || caption?.url.slice(-24) || "";
}

function qualityLabel(quality: string, levels: HlsLevel[]): string {
  if (quality === "auto" || !levels.length) return "Auto";
  const level = levels.find((l) => String(l.height) === quality);
  return level ? `${level.height}p` : "Auto";
}

function audioTrackLabel(current: number, tracks: HlsAudioTrack[], hlsInstance: unknown): string {
  const list = (hlsInstance as { audioTracks?: { name?: string; lang?: string }[] } | null)?.audioTracks;
  if (list?.length) {
    const active = list[current];
    return active?.name || active?.lang || `Pistă ${current + 1}`;
  }
  return tracks.length ? tracks[current]?.name || "Auto" : "Auto";
}

function applyQuality(hlsInstance: unknown, quality: string, setQualityState: (q: string) => void): void {
  const hls = hlsInstance as { levels?: { height: number }[]; currentLevel?: number } | null;
  if (!hls?.levels) return;
  if (quality === "auto") { hls.currentLevel = -1; setQualityState("auto"); return; }
  const index = hls.levels.findIndex((l) => String(l.height) === quality);
  if (index >= 0) { hls.currentLevel = index; setQualityState(quality); }
}

function colorLabel(key: string): string {
  return { white: "Alb", yellow: "Galben", cyan: "Cyan", magenta: "Magenta" }[key] || key;
}
