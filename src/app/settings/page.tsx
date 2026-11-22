"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Upload, UserRound, Trash2, Activity, Database, ShieldCheck, X } from "lucide-react";

import { useActiveProfile, useStorageField } from "@/lib/storage/hooks";
import { createBackup, importBackup, validateBackup, deleteProfile, normalizePlayerSettings, CONTROL_KEYS, CONTROL_LABELS } from "@/lib/storage/profiles";
import { normalizePreferences } from "@/lib/storage/preferences";
import "../settings-exit.css";

export default function SettingsPage() {
  const router = useRouter();
  const profile = useActiveProfile();
  const [prefs, setPrefs] = useStorageField<Record<string, unknown>>("cadru-next.preferences");
  const [settings, setSettings] = useStorageField<Record<string, unknown>>("cadru-next.player-settings");
  const preferences = normalizePreferences(prefs);
  const playerSettings = normalizePlayerSettings(settings);
  const [newProfile, setNewProfile] = useState("");
  const [profileError, setProfileError] = useState("");
  const [importNote, setImportNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Ieșire rapidă din setări: buton „Închide" + tasta Escape.
  // Revenim de unde a venit userul; dacă pagina a fost deschisă direct (fără istoric
  // în cadrul site-ului), mergem la catalog.
  const exitSettings = () => {
    try {
      const sameOrigin = document.referrer && new URL(document.referrer).origin === window.location.origin;
      if (sameOrigin && window.history.length > 1) router.back();
      else router.push("/");
    } catch {
      router.push("/");
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") exitSettings(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exportBackup = () => {
    const payload = createBackup();
    const blob = new Blob([JSON.stringify({ ...payload, exportedAt: new Date().toISOString(), app: "cadru-stream" }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cadru-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setImportNote("Backupul a fost exportat.");
  };

  const onImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const error = validateBackup(parsed);
      if (error) {
        setImportNote(error);
        return;
      }
      const result = importBackup(parsed);
      setImportNote(result || "Importul a reușit. Profilurile noi apar în selector.");
    } catch {
      setImportNote("Fișier invalid.");
    }
  };

  return (
    <div className="page-settings">
      <div className="settings-topbar">
        <h1 className="page-title">Setări</h1>
        <button type="button" className="settings-exit" onClick={exitSettings} data-tv-focus aria-label="Ieși din setări și revino la catalog">
          <X size={16} aria-hidden />
          <span>Închide</span>
        </button>
      </div>

      <section className="settings-card" aria-labelledby="profiles-title">
        <h2 id="profiles-title" className="section-title"><UserRound size={16} aria-hidden /> Profiluri</h2>
        <div className="profile-list">
          {profile.profiles.map((p) => (
            <div key={p.id} className={`profile-row ${p.id === profile.active ? "active" : ""}`} data-tv-focus>
              <button type="button" className="profile-select" onClick={() => profile.setProfile(p.id)} data-tv-focus>
                <span className="profile-name">{p.name}</span>
                {p.id === profile.active && <span className="profile-badge">activ</span>}
              </button>
              {p.id !== "default" && (
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => {
                    const error = deleteProfile(p.id);
                    setProfileError(error || "");
                  }}
                  aria-label={`Șterge profilul ${p.name}`}
                  data-tv-focus
                >
                  <Trash2 size={14} aria-hidden />
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="profile-create">
          <input
            type="text"
            value={newProfile}
            onChange={(e) => setNewProfile(e.target.value)}
            placeholder="Nume profil nou…"
            maxLength={40}
            aria-label="Nume profil nou"
            data-tv-focus
          />
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              const error = profile.addProfile(newProfile);
              setProfileError(error || "");
              if (!error) setNewProfile("");
            }}
            data-tv-focus
          >
            Adaugă profil
          </button>
        </div>
        {profileError && <p className="note error">{profileError}</p>}
        <p className="note">Fiecare profil păstrează separat: istoricul, progresul, lista personală, colecțiile, sursa preferată și setările de subtitrări.</p>
      </section>

      <section className="settings-card" aria-labelledby="backup-title">
        <h2 id="backup-title" className="section-title"><Database size={16} aria-hidden /> Backup și transfer</h2>
        <div className="backup-actions">
          <button type="button" className="btn glass" onClick={exportBackup} data-tv-focus>
            <Download size={15} aria-hidden /> Exportă backup
          </button>
          <button type="button" className="btn glass" onClick={() => fileRef.current?.click()} data-tv-focus>
            <Upload size={15} aria-hidden /> Importă backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportFile(f); }}
          />
        </div>
        {importNote && <p className="note">{importNote}</p>}
        <p className="note">Backupul include toate profilurile cu datele lor. Importul nu suprascrie datele existente.</p>
      </section>

      <section className="settings-card" aria-labelledby="prefs-title">
        <h2 id="prefs-title" className="section-title"><Activity size={16} aria-hidden /> Preferințe</h2>
        <div className="pref-grid">
          <label className="pref-row">
            <input
              type="checkbox"
              checked={preferences.tvMode}
              onChange={(e) => setPrefs({ ...preferences, tvMode: e.target.checked })}
              data-tv-focus
            />
            <span>Mod TV (navigare telecomandă, focus mărit)</span>
          </label>
          <label className="pref-row">
            <input
              type="checkbox"
              checked={preferences.previewAutoplay}
              onChange={(e) => setPrefs({ ...preferences, previewAutoplay: e.target.checked })}
              data-tv-focus
            />
            <span>Autoplay la reluarea vizionării</span>
          </label>
          <label className="pref-row">
            <input
              type="checkbox"
              checked={preferences.autoRoSubtitles}
              onChange={(e) => setPrefs({ ...preferences, autoRoSubtitles: e.target.checked })}
              data-tv-focus
            />
            <span>Prioritate subtitrări românești</span>
          </label>
          <label className="pref-row">
            <span>Sursa preferată</span>
            <select
              value={preferences.preferredServer}
              onChange={(e) => setPrefs({ ...preferences, preferredServer: e.target.value })}
              data-tv-focus
            >
              <option value="wing">Wing (nativ)</option>
              <option value="vidsrc">Orion (VidSrc)</option>
              <option value="autoembed">Atlas (AutoEmbed)</option>
              <option value="vidy">Vega (Vidy)</option>
              <option value="moviesapi">Lyra (MoviesAPI)</option>
              <option value="embedwave">Apollo (EmbedWave)</option>
              <option value="vidcore">Sirius (Vidcore)</option>
              <option value="vidrift">Phoenix (Vidrift)</option>
              <option value="viduki">Nova (Viduki)</option>
              <option value="vidking">Vidking</option>
            </select>
          </label>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="controls-title">
        <h2 id="controls-title" className="section-title"><ShieldCheck size={16} aria-hidden /> Comenzi vizibile în player</h2>
        <div className="controls-toggles">
          {CONTROL_KEYS.map((key) => (
            <label key={key} className="pref-row">
              <input
                type="checkbox"
                checked={playerSettings.controls.includes(key)}
                onChange={(e) => {
                  const next = e.target.checked
                    ? CONTROL_KEYS.filter((k) => playerSettings.controls.includes(k) || k === key)
                    : playerSettings.controls.filter((k) => k !== key);
                  setSettings({ ...playerSettings, controls: next });
                }}
                data-tv-focus
              />
              <span>{CONTROL_LABELS[key]}</span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}
