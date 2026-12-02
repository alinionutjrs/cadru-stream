"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play, Pause, Volume2, Volume1, VolumeX, Maximize, Minimize,
  PictureInPicture2, SkipBack, SkipForward, Settings, Subtitles as SubtitlesIcon,
  ListVideo, AudioWaveform, Airplay, Gauge, Timer,
  Check, RotateCcw, Upload, WifiOff, MonitorPlay, RefreshCw,
  Moon, Users, Info, Type, Link as LinkIcon,
} from "lucide-react";

import { buildEmbedUrl, isEmbedSource, nextEmbedAfter, presentServer, SERVER_SOURCES, type MediaKind } from "@/lib/servers";
import { normalizeTvKey } from "@/lib/tv-keys";
import { roSourceNames, langFlag, langName } from "@/lib/subtitle-meta";
import { normalizePreferences } from "@/lib/storage/preferences";
import { parseCues, srtToVtt, type SubtitleCue } from "@/lib/subtitle-file";
import { alignWithReference, alignWithVadEnvelope, describeCorrection } from "@/lib/sync-engine";
import { offsetKey, readOffsets, saveOffset, clearOffset, findExactOffset } from "@/lib/storage/sub-offsets";
import { normalizePlayerSettings, historyKey, type PlayerSettings } from "@/lib/storage/profiles";
import { useActiveProfile, useStorageField } from "@/lib/storage/hooks";
import { readField, readProfiles } from "@/lib/storage/profiles";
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
type MenuId = "none" | "servers" | "subs" | "sync" | "episodes" | "settings" | "quality" | "audio" | "captions" | "heard" | "playback" | "sleep" | "party";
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
  const preferredAppliedRef = useRef(false);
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
  // canPip se stabilește DOAR în efect (document.pictureInPictureEnabled nu poate fi citit în render — diferență SSR/client → React #418)
  const [canPip, setCanPip] = useState(false);
  useEffect(() => { setCanPip(typeof document !== "undefined" && document.pictureInPictureEnabled === true); }, []);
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
  // Redarea automată rulează o singură dată per stream (nu se redeclanșează la pauză/redare).
  const autoPlayedForRef = useRef<Set<string>>(new Set());
  // Panou Subtitrări (stil cinejoy): căutare limbi + limba extinsă.
  const [langQuery, setLangQuery] = useState("");
  const [openLang, setOpenLang] = useState<string | null>(null);
  // Sleep Timer (real): minute alese + secunde rămase afișate.
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  // Watch Party: countdown comun + link cu poziția curentă.
  const [partyCountdown, setPartyCountdown] = useState<number | null>(null);
  const partyTimerRef = useRef<number | null>(null);
  // Ultima subtitrare activă (pentru toggle-ul „Enable Subtitles").
  const lastCaptionRef = useRef<CaptionOption | null>(null);
  // Parametrul ?t= din URL (link Watch Party) — aplicat o dată per stream.
  const tAppliedRef = useRef<Set<string>>(new Set());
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
    const url = buildEmbedUrl(target, item.kind, String(item.id), season, episode, resumeAt.current && resumeAt.current > 10 ? Math.floor(resumeAt.current) : 0);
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
      // „Sursa preferată" din Setări se aplică o singură dată, la prima încărcare,
      // doar dacă e un embed valid (wing/vidking rămân pe rezolvarea nativă).
      if (!preferredAppliedRef.current) {
        preferredAppliedRef.current = true;
        // Citire SINCRON din localStorage: starea hidratată (sitePrefs) nu e disponibilă la primul efect.
        try {
          const registry = readProfiles();
          const rawPrefs = readField<Record<string, unknown>>("cadru-next.preferences", registry.active);
          const pref = normalizePreferences(rawPrefs).preferredServer;
          if (pref && pref !== "wing" && pref !== "vidking" && (SERVER_SOURCES.some((srv) => srv.id === pref) || pref === "vidfast")) {
            switchToEmbed(pref, false);
            return;
          }
        } catch {
          // preferințe indisponibile — se continuă cu sursa nativă
        }
      }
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
    if (ro && sitePrefs.autoRoSubtitles && !userCaptionChoiceRef.current) {
      if (activeCaption?.url !== ro.url) selectCaption(ro);
      return;
    }
    if (!activeCaption && prefs.autoCaptions) {
      const pick = allCaptions.find((c) => c.lang === "en") || allCaptions[0] || null;
      if (pick) selectCaption(pick);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allCaptions, sitePrefs.autoRoSubtitles]);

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

  /* --------------------- Sleep Timer & Watch Party --------------------- */

  const sleepStart = useCallback((minutes: number) => {
    if (sleepTimerRef.current) { window.clearInterval(sleepTimerRef.current); sleepTimerRef.current = null; }
    if (!minutes) {
      setSleepMinutes(null);
      setSleepRemaining(null);
      setToast("Sleep Timer anulat.");
      return;
    }
    setSleepMinutes(minutes);
    const deadline = Date.now() + minutes * 60000;
    setSleepRemaining(minutes * 60);
    sleepTimerRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setSleepRemaining(left);
      if (left <= 0) {
        if (sleepTimerRef.current) { window.clearInterval(sleepTimerRef.current); sleepTimerRef.current = null; }
        videoRef.current?.pause();
        setSleepMinutes(null);
        setSleepRemaining(null);
        setToast("Sleep Timer: redarea a fost oprită. Somn ușor!");
      }
    }, 1000);
    setToast(`Sleep Timer: pauză automată în ${minutes} minute.`);
  }, []);

  useEffect(() => () => { if (sleepTimerRef.current) window.clearInterval(sleepTimerRef.current); if (partyTimerRef.current) window.clearInterval(partyTimerRef.current); }, []);

  const partyCopyLink = useCallback(() => {
    const v = videoRef.current;
    const url = new URL(window.location.href);
    if (v) url.searchParams.set("t", String(Math.round(v.currentTime)));
    navigator.clipboard?.writeText(url.toString()).then(
      () => setToast("Link cu poziția curentă copiat. Trimite-l și apăsați „Pornește împreună” în același timp."),
      () => setToast("Linkul nu a putut fi copiat.")
    );
  }, []);

  const partyStart = useCallback(() => {
    if (partyTimerRef.current) { window.clearInterval(partyTimerRef.current); partyTimerRef.current = null; }
    let left = 10;
    setPartyCountdown(left);
    partyTimerRef.current = window.setInterval(() => {
      left -= 1;
      setPartyCountdown(left);
      if (left <= 0) {
        if (partyTimerRef.current) { window.clearInterval(partyTimerRef.current); partyTimerRef.current = null; }
        setPartyCountdown(null);
        setMenu("none");
        videoRef.current?.play().catch(() => undefined);
        setToast("Watch Party: redarea a pornit sincronizat. Distracție plăcută!");
      }
    }, 1000);
  }, []);

  // Parametrul ?t= (link partajat) — poziționare o dată per stream
  const seekToSharedTime = useCallback((streamKey: string) => {
    const raw = new URLSearchParams(window.location.search).get("t");
    const seconds = raw ? Number(raw) : NaN;
    const v = videoRef.current;
    if (v && Number.isFinite(seconds) && seconds > 0 && !tAppliedRef.current.has(streamKey)) {
      tAppliedRef.current.add(streamKey);
      v.currentTime = seconds;
      setToast(`Ai deschis linkul de Watch Party — redarea pornește de la ${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}.`);
    }
  }, []);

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

  // Grupare subtitrări pe limbi (stil cinejoy): RO primul, EN al doilea, apoi alfabetic.
  const captionGroups = useMemo(() => {
    const m = new Map<string, CaptionOption[]>();
    for (const c of allCaptions) {
      const arr = m.get(c.lang) || [];
      arr.push(c);
      m.set(c.lang, arr);
    }
    const keys = [...m.keys()].sort((a, b) => {
      if (a === "ro") return -1;
      if (b === "ro") return 1;
      if (a === "en") return 1;
      if (b === "en") return -1;
      return langName(a).localeCompare(langName(b), "ro");
    });
    return keys.map((lang) => ({ lang, items: m.get(lang)! }));
  }, [allCaptions]);

  // Toggle „Enable Subtitles": oprește sau reactivează ultima subtitrare aleasă.
  const toggleSubtitles = useCallback(() => {
    if (activeCaption) {
      lastCaptionRef.current = activeCaption;
      chooseCaption(null);
      return;
    }
    const restore = lastCaptionRef.current ?? allCaptions.find((c) => c.lang === "ro") ?? allCaptions[0] ?? null;
    chooseCaption(restore);
  }, [activeCaption, chooseCaption, allCaptions]);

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
      console.log("RESUME-EFFECT", profileId, item.kind, item.id, "setat:", resumeAt.current);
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

  /** Progres din mesajele embedului (VidFast PLAYER_EVENT) — scrie direct în istoric. */
  const saveEmbedProgress = useCallback((time: number, duration: number, completed: boolean) => {
    if (!Number.isFinite(time) || time <= 0) return;
    const now = Date.now();
    if (!completed && now - progressSaved.current < 5000) return;
    progressSaved.current = now;
    try {
      const key = profileId === "default" ? "cadru-next.history" : `cadru.profile.${profileId}.cadru-next.history`;
      const list = JSON.parse(localStorage.getItem(key) || "[]") as Array<Record<string, unknown>>;
      const entryKey = historyKey(item, season, episode);
      const idOf = (h: Record<string, unknown>) => historyKey(h.item as { kind: MediaKind; id: number }, h.season as string | undefined, h.episode as string | undefined);
      const next = [
        { item, season: isTv ? season : undefined, episode: isTv ? episode : undefined, time, duration, updated: now, completed, provider: source },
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
    () => {
      console.log("RESUME-MEMO", phase, source, resumeAt.current);
      return phase === "embed" ? buildEmbedUrl(source, item.kind, String(item.id), season, episode, resumeAt.current && resumeAt.current > 10 ? Math.floor(resumeAt.current) : 0) : null;
    },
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

  /* Puntea de mesaje VidFast (§9.33, patern Nightflix):
     - { type: "PLAYER_EVENT", data: { event, currentTime, duration, ... } } — progres periodic
     - payload legacy plat { id, timestamp/currentTime, duration, progress }
     - { event: "status", data: 404 } — sursa nu are titlul → failover automat
     Salvează progresul în istoric (Continuare vizionare funcționează și pe embed). */
  useEffect(() => {
    if (phase !== "embed") return;
    const onEmbedMessage = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      let root: Record<string, unknown> | null = null;
      try {
        if (typeof e.data === "string") root = JSON.parse(e.data) as Record<string, unknown>;
        else if (e.data && typeof e.data === "object") root = e.data as Record<string, unknown>;
      } catch { return; }
      if (!root) return;
      if ((root.event as string) === "status" && Number(root.data) >= 400) {
        setStatusMessage("Sursa nu are titlul — se schimbă automat…");
        manualEmbedFailover();
        return;
      }
      let event = "timeupdate";
      let currentTime = 0;
      let duration = 0;
      if ((root.type as string) === "PLAYER_EVENT") {
        const d = (root.data || {}) as Record<string, unknown>;
        event = String(d.event || "timeupdate").toLowerCase();
        currentTime = Number(d.currentTime) || 0;
        duration = Number(d.duration) || 0;
      } else {
        const d = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;
        const ts = Number(d.timestamp ?? d.currentTime) || 0;
        const pct = Number(d.progress) || 0;
        if (!ts && !pct) return;
        currentTime = ts;
        duration = Number(d.duration) || (pct > 0 && ts > 0 ? ts / (pct / 100) : 0);
      }
      if (event === "ended") {
        saveEmbedProgress(duration || currentTime, duration, true);
        return;
      }
      if (currentTime > 0) saveEmbedProgress(currentTime, duration, false);
    };
    window.addEventListener("message", onEmbedMessage);
    return () => window.removeEventListener("message", onEmbedMessage);
  }, [phase, manualEmbedFailover, saveEmbedProgress]);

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
            /* VidFast încarcă scripturi de pop-under care Anulează tap-urile și deschid ferestre
               publicitare (fix Nightflix 3.0.1). Sandbox FĂRĂ allow-popups / allow-top-navigation
               le blochează la nivel de browser; scripturile playerului rulează în continuare. */
            sandbox={embedUrl.includes("vidfast.vc") ? "allow-scripts allow-same-origin allow-forms allow-presentation" : undefined}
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
              if (streamUrl) seekToSharedTime(streamUrl);
              if (v && sitePrefs.autoSkipIntro && streamUrl && !introSkippedForRef.current.has(streamUrl)) {
                introSkippedForRef.current.add(streamUrl);
                if (v.currentTime < 90) {
                  v.currentTime = 95;
                  setToast("Intro-ul a fost sărit automat (Setări → Redare).");
                }
              }
              if (v && (prefs.autoPlay || sitePrefs.previewAutoplay) && streamUrl && !autoPlayedForRef.current.has(streamUrl)) {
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
            <PlayerMenu title="Servers" onClose={() => setMenu("none")} wide>
              {[
                { id: "wing", name: "Wing", sub: resolveInfo?.server && resolveInfo.server !== "vidora" ? `Cel mai rapid lane · ${resolveInfo.server}` : "Stream nativ · lane-uri gateway", active: source === "wing" && resolveInfo?.server !== "vidora" },
                { id: "vidora", name: "VidSpark", sub: "MoviesAPI · stream nativ cu subtitrări", active: source === "wing" && resolveInfo?.server === "vidora" },
                ...[...SERVER_SOURCES.map((s) => s.id), "vidking", "vidfast"].map((id) => ({ id, name: presentServer(id).alias, sub: presentServer(id).realName, active: source === id })),
              ].map((srv) => (
                <button key={srv.id} type="button" className={`server-row ${srv.active ? "active" : ""}`} onClick={() => switchSource(srv.id)} data-tv-focus>
                  <span className="server-flag" aria-hidden>🇺🇸</span>
                  <span className="server-name">{srv.name}<span className="server-sub">{srv.sub}</span></span>
                  {srv.active && <span className="server-check" aria-hidden><Check size={16} /></span>}
                </button>
              ))}
              {phase === "embed" && <p className="menu-note">Pe sursele embed comenzile directoare rămân în playerul furnizorului.</p>}
              <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
            </PlayerMenu>
          )}

          {menu === "subs" && (
            <PlayerMenu title="Subtitrări" onClose={() => setMenu("none")} wide action={{ label: "Customize", onClick: () => setMenu("captions") }}>
              <button type="button" className={`server-row ${!activeCaption ? "active" : ""}`} onClick={() => chooseCaption(null)} data-tv-focus>
                <span className="server-name">Off</span>
                {!activeCaption && <span className="server-check" aria-hidden><Check size={16} /></span>}
              </button>
              <label className="server-row" data-tv-focus>
                <span className="server-name">Încarcă subtitrare (SRT / VTT)</span>
                <Upload size={16} aria-hidden />
                <input type="file" accept=".srt,.vtt,text/vtt" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setMenu("none"); uploadSubtitle(f); } }} />
              </label>
              <button type="button" className="server-row" onClick={() => setMenu("sync")} data-tv-focus>
                <span className="server-name">Sync subtitle to audio</span>
                <span className="server-chev" aria-hidden>›</span>
              </button>
              <div className="menu-search lang-search">
                <input
                  type="search"
                  placeholder="Caută limba…"
                  value={langQuery}
                  onChange={(e) => setLangQuery(e.target.value)}
                  aria-label="Caută limba subtitrării"
                  data-tv-focus
                />
              </div>
              {captionGroups
                .filter((g) => !langQuery.trim() || langName(g.lang).toLocaleLowerCase("ro").includes(langQuery.trim().toLocaleLowerCase("ro")))
                .map((g) => (
                  <div key={g.lang} className="lang-group">
                    <button type="button" className={`server-row lang ${openLang === g.lang ? "open" : ""}`} onClick={() => setOpenLang(openLang === g.lang ? null : g.lang)} data-tv-focus>
                      <span className="server-flag" aria-hidden>{langFlag(g.lang)}</span>
                      <span className="server-name">{langName(g.lang)}</span>
                      <span className="server-count">{g.items.length}</span>
                      <span className="server-chev" aria-hidden>›</span>
                    </button>
                    {openLang === g.lang && g.items.slice(0, 10).map((c) => (
                      <button key={c.url} type="button" className={`server-row version ${activeCaption?.url === c.url ? "active" : ""}`} onClick={() => chooseCaption(c)} data-tv-focus>
                        <span className="server-name small">{c.label}</span>
                        {activeCaption?.url === c.url && <span className="server-check" aria-hidden><Check size={14} /></span>}
                      </button>
                    ))}
                  </div>
                ))}
              {!captionGroups.length && (
                <p className="menu-note">Nicio subtitrare găsită încă. Sunt consultate OpenSubtitles v3 + subs5 și track-urile native (Wing/VidSpark). Apasă „Caută subtitrări” din Playback Settings sau schimbă sursa.</p>
              )}
              {phase === "embed" && <p className="menu-note">Pe sursele embed subtitrările le oferă furnizorul. Pentru RO garantat, comută pe o sursă nativă din cardul SERVER.</p>}
              <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
            </PlayerMenu>
          )}

          {menu === "sync" && (
            <PlayerMenu title="Sync to audio" onClose={() => setMenu("none")} wide>
              <div className="sync-hero">
                <span className="sync-orb" aria-hidden><AudioWaveform size={26} /></span>
                <p className="sync-lead">Subtitrările nu sunt sincrone? Le aliniem noi.</p>
              </div>
              {!cues.length && (
                <div className="sync-info" role="status">
                  <Info size={15} aria-hidden />
                  <span>Activează întâi subtitrările, apoi revino aici.</span>
                </div>
              )}
              <button type="button" className="btn primary sync-start" onClick={runSync} disabled={syncState?.running || !cues.length} data-tv-focus>
                <RefreshCw size={15} className={syncState?.running ? "spin" : ""} aria-hidden />
                {syncState?.running ? (syncState.strategy === "audio" ? "Analiză audio…" : "Se sincronizează…") : "Start sync"}
              </button>
              {syncState?.running && syncState.strategy === "audio" && (
                <div className="sync-progress" aria-live="polite">
                  <div className="sync-progress-bar"><span style={{ width: `${Math.round(syncState.progress * 100)}%` }} /></div>
                  <span className="menu-sub">{syncState.message}</span>
                </div>
              )}
              {cues.length > 0 && (
                <>
                  <div className="sync-offset-display" aria-live="polite">
                    <span>Offset activ: <strong>{captionTotalOffset > 0 ? "+" : captionTotalOffset < 0 ? "−" : ""}{Math.abs(captionTotalOffset).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} s</strong></span>
                    {syncDrift !== 0 && <span className="menu-sub">Drift: {syncDrift > 0 ? "+" : "−"}{Math.abs(syncDrift).toLocaleString("ro-RO", { maximumFractionDigits: 2 })} s/oră</span>}
                    {syncMemoryNote && <span className="menu-sub">{syncMemoryNote}</span>}
                  </div>
                  <div className="sync-nudge">
                    <button type="button" onClick={() => manualAdjust(-1)} data-tv-focus>−1 s</button>
                    <button type="button" onClick={() => manualAdjust(-0.1)} data-tv-focus>−0,1 s</button>
                    <button type="button" onClick={() => manualAdjust(0.1)} data-tv-focus>+0,1 s</button>
                    <button type="button" onClick={() => manualAdjust(1)} data-tv-focus>+1 s</button>
                  </div>
                  <MenuRow onClick={() => setMenu("heard")} hint="Ajustare precisă" hintLabel="Deschide">
                    <span className="menu-alias">„Replica auzită”</span>
                    <span className="menu-sub">Apasă textul replicii exact când o auzi</span>
                  </MenuRow>
                </>
              )}
              <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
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
              <div className="settings-grid">
                <button type="button" className="settings-card" onClick={() => setMenu("quality")} data-tv-focus>
                  <span className="card-label">Calitate</span>
                  <strong>{qualityLabel(quality, levels)}</strong>
                </button>
                <button type="button" className="settings-card" onClick={() => setMenu("servers")} data-tv-focus>
                  <span className="card-label">Server</span>
                  <strong>{source === "wing" ? (resolveInfo?.server === "vidora" ? "VidSpark" : resolveInfo?.server || "Wing") : presentServer(source).alias}</strong>
                </button>
                <button type="button" className="settings-card" onClick={() => setMenu("subs")} data-tv-focus>
                  <span className="card-label">Subtitrări</span>
                  <strong>{activeCaption ? langName(activeCaption.lang) : "Off"}</strong>
                </button>
                <button type="button" className="settings-card" onClick={() => setMenu("audio")} data-tv-focus>
                  <span className="card-label">Audio</span>
                  <strong>{audioTracks.length ? audioTrackLabel(audioTrack, audioTracks, hls.current) || "Pistă" : "Original"}</strong>
                </button>
              </div>
              <MenuRow onClick={() => setMenu("sleep")} hint={sleepRemaining !== null ? `${Math.floor(sleepRemaining / 60)}:${String(sleepRemaining % 60).padStart(2, "0")} rămase` : "Off"} hintLabel="Sleep Timer">
                <span className="menu-alias"><Moon size={14} aria-hidden style={{ marginRight: 8, verticalAlign: -2 }} />Sleep Timer</span>
                <span className="menu-sub">Oprește redarea automat la timpul ales</span>
              </MenuRow>
              <MenuRow onClick={() => setMenu("party")} hintLabel="Watch Party">
                <span className="menu-alias"><Users size={14} aria-hidden style={{ marginRight: 8, verticalAlign: -2 }} />Watch Party</span>
                <span className="menu-sub">Link cu poziția curentă + start sincronizat</span>
              </MenuRow>
              <MenuRow active={!!activeCaption} onClick={toggleSubtitles} hint={activeCaption ? "pornite" : "oprite"} hintLabel="Comută">
                <span className="menu-alias"><SubtitlesIcon size={14} aria-hidden style={{ marginRight: 8, verticalAlign: -2 }} />Enable Subtitles</span>
                <span className="menu-sub">Comută subtitrările on/off</span>
              </MenuRow>
              <MenuRow onClick={() => setMenu("playback")} hintLabel="Playback Settings">
                <span className="menu-alias"><MonitorPlay size={14} aria-hidden style={{ marginRight: 8, verticalAlign: -2 }} />Playback Settings</span>
                <span className="menu-sub">Autoplay, episod următor, buclă, viteză, salt</span>
              </MenuRow>
              <MenuRow onClick={() => setMenu("captions")} hintLabel="Subtitle Settings">
                <span className="menu-alias"><Type size={14} aria-hidden style={{ marginRight: 8, verticalAlign: -2 }} />Subtitle Settings</span>
                <span className="menu-sub">Font, mărime, culoare, fundal, poziție, offset</span>
              </MenuRow>
              {isNative && (
                <MenuRow onClick={remotePrompt} hintLabel="Redare pe alt dispozitiv">
                  <span className="menu-alias"><Airplay size={14} aria-hidden style={{ marginRight: 8, verticalAlign: -2 }} />Redare pe alt dispozitiv</span>
                  <span className="menu-sub">AirPlay / dispozitive din rețea</span>
                </MenuRow>
              )}
              <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
            </PlayerMenu>
          )}

          {menu === "playback" && (
            <PlayerMenu title="Playback Settings" onClose={() => setMenu("none")} wide>
              <MenuSection label="Comportament la redare">
                <MenuRow active={prefs.autoPlay} onClick={() => updateSettings({ autoPlay: !prefs.autoPlay })} hint={prefs.autoPlay ? "pornit" : "oprit"}>
                  <span className="menu-alias">Redare automată la încărcare</span>
                </MenuRow>
                <MenuRow active={prefs.autoNext} onClick={() => updateSettings({ autoNext: !prefs.autoNext })} hint={prefs.autoNext ? "pornit" : "oprit"}>
                  <span className="menu-alias">Trecere automată la episodul următor</span>
                </MenuRow>
                <MenuRow active={prefs.loop} onClick={() => updateSettings({ loop: !prefs.loop })} hint={prefs.loop ? "pornit" : "oprit"}>
                  <span className="menu-alias">Buclă (repetă la infinit)</span>
                </MenuRow>
                <MenuRow active={prefs.startMuted} onClick={() => updateSettings({ startMuted: !prefs.startMuted })} hint={prefs.startMuted ? "pornit" : "oprit"}>
                  <span className="menu-alias">Pornire fără sunet</span>
                </MenuRow>
              </MenuSection>
              <MenuSection label="Viteză de redare (memorată)">
                <div className="settings-chips">
                  {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                    <button key={rate} type="button" className={`settings-chip ${mediaState.rate === rate ? "active" : ""}`} onClick={() => { const v = videoRef.current; if (v) { v.playbackRate = rate; updateSettings({ rate: rate as PlayerSettings["rate"] }); } }} data-tv-focus>
                      {rate === 1 ? "Normală" : rate.toLocaleString("ro-RO") + "×"}
                    </button>
                  ))}
                </div>
              </MenuSection>
              <MenuSection label="Pas de salt">
                <div className="settings-chips">
                  {[5, 10, 15, 20, 30, 60].map((sec) => (
                    <button key={sec} type="button" className={`settings-chip ${prefs.seekSeconds === sec ? "active" : ""}`} onClick={() => updateSettings({ seekSeconds: sec as PlayerSettings["seekSeconds"] })} data-tv-focus>
                      ± {sec} s
                    </button>
                  ))}
                </div>
              </MenuSection>
              <MenuSection label="Resetare">
                <MenuRow onClick={() => { updateSettings(normalizePlayerSettings(null)); setToast("Setările playerului au fost resetate la valorile implicite."); }}>
                  <span className="menu-alias">Resetează la valorile implicite</span>
                </MenuRow>
              </MenuSection>
              <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
            </PlayerMenu>
          )}

          {menu === "sleep" && (
            <PlayerMenu title="Sleep Timer" onClose={() => setMenu("none")}>
              {[0, 15, 30, 45, 60, 90].map((m) => (
                <MenuRow key={m} active={sleepMinutes === m || (m === 0 && sleepMinutes === null)} onClick={() => sleepStart(m)} hint={m > 0 && sleepMinutes === m && sleepRemaining !== null ? `${Math.floor(sleepRemaining / 60)}:${String(sleepRemaining % 60).padStart(2, "0")} rămase` : undefined}>
                  <span className="menu-alias">{m === 0 ? "Off" : `${m} minute`}</span>
                  <span className="menu-sub">{m === 0 ? "Anulează cronometrul" : `Pauză automată în ${m} minute`}</span>
                </MenuRow>
              ))}
              <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
            </PlayerMenu>
          )}

          {menu === "party" && (
            <PlayerMenu title="Watch Party" onClose={() => setMenu("none")} wide>
              <p className="menu-note">Redați același titlu împreună: copiază linkul cu poziția curentă, trimite-l prietenilor, apoi toți apasă „Pornește împreună” — countdown-ul pornește redarea în același moment. Linkul deschide filmul exact de la momentul copiat.</p>
              <MenuRow onClick={partyCopyLink} hintLabel="Copiază">
                <span className="menu-alias"><LinkIcon size={14} aria-hidden style={{ marginRight: 8, verticalAlign: -2 }} />Copiază linkul cu poziția curentă</span>
                <span className="menu-sub">include ?t= cu minutul exact</span>
              </MenuRow>
              {partyCountdown === null ? (
                <MenuRow onClick={partyStart} hintLabel="Start">
                  <span className="menu-alias">Pornește împreună în 10 s</span>
                  <span className="menu-sub">Countdown vizibil, apoi redarea pornește singură</span>
                </MenuRow>
              ) : (
                <div className="party-count" aria-live="polite">Redarea pornește în {partyCountdown}…</div>
              )}
              <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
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
                          <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
            </PlayerMenu>
          )}

          {menu === "quality" && (
            <PlayerMenu title="Calitate video" onClose={() => setMenu("none")}>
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
                          <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
            </PlayerMenu>
          )}

          {menu === "audio" && (
            <PlayerMenu title="Pistă audio" onClose={() => setMenu("none")}>
              {!audioTracks.length && <p className="menu-note">Acest stream nu are piste audio alternative.</p>}
              {audioTracks.map((t) => (
                <MenuRow key={t.id} active={audioTrack === t.id} onClick={() => { if (hls.current) { hls.current.audioTrack = t.id; setAudioTrack(t.id); setMenu("none"); } }}>
                  <span className="menu-alias">{t.name}</span>
                  {t.lang && <span className="menu-sub">{t.lang}</span>}
                </MenuRow>
              ))}
                          <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
            </PlayerMenu>
          )}

          {menu === "captions" && (
            <PlayerMenu title="Aspect subtitrări" onClose={() => setMenu("none")} wide>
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
                          <button type="button" className="sheet-close" onClick={() => setMenu("none")} data-tv-focus>CLOSE</button>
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
            {controlButtons("pip") && isNative && canPip && (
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
