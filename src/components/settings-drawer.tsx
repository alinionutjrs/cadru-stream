"use client";

/**
 * Sertarul de Setări al site-ului — replica meniului Settings din cinejoy.pk,
 * variantă CADRU: fiecare control e legat la stare reală (preferințele site-ului
 * și ale playerului) și are efect imediat, vizibil pe pagini.
 */

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { THEMES, normalizePreferences } from "@/lib/storage/preferences";
import {
  normalizePlayerSettings, CONTROL_KEYS, CONTROL_LABELS, SEEK_SECONDS, type PlayerSettings,
} from "@/lib/storage/profiles";
import { useStorageField } from "@/lib/storage/hooks";

type SitePrefs = ReturnType<typeof normalizePreferences>;

function Toggle({ label, description, on, onToggle }: { label: string; description: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`pref-toggle ${on ? "on" : ""}`} onClick={onToggle} aria-pressed={on} data-tv-focus>
      <span className="pref-toggle-text">
        <span className="pref-toggle-label">{label}</span>
        <span className="pref-toggle-desc">{description}</span>
      </span>
      <span className="pref-switch" aria-hidden><span className="pref-knob" /></span>
    </button>
  );
}

function Chips({ options, value, onPick }: { options: { id: string; label: string }[]; value: string; onPick: (id: string) => void }) {
  return (
    <div className="pref-chips">
      {options.map((o) => (
        <button key={o.id} type="button" className={`settings-chip ${value === o.id ? "active" : ""}`} onClick={() => onPick(o.id)} data-tv-focus>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [siteRaw, setSiteRaw] = useStorageField<Record<string, unknown>>("cadru-next.preferences");
  const [playerRaw, setPlayerRaw] = useStorageField<Record<string, unknown>>("cadru-next.player-settings");
  const site = useMemo(() => normalizePreferences(siteRaw), [siteRaw]);
  const player = useMemo(() => normalizePlayerSettings(playerRaw), [playerRaw]);
  const [accentOpen, setAccentOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const setSite = (patch: Partial<SitePrefs>) => setSiteRaw({ ...site, ...patch });
  const setPlayer = (patch: Partial<PlayerSettings>) => setPlayerRaw({ ...player, ...patch });
  const themeNames: Record<string, string> = {
    default: "Implicit", surface: "Suprafață", aero: "Aero", blue: "Albastru", teal: "Turcoaz",
    forest: "Pădure", mocha: "Mocca", red: "Roșu", pink: "Roz", dark: "Gri", amoled: "AMOLED",
    netflix: "Netflix",
  };
  const fontOptions = [
    { id: "clean", label: "Cinejoy (modern)" },
    { id: "classic", label: "Netflix (clasic)" },
    { id: "rounded", label: "Montserrat (rotund)" },
  ];

  // Portal în <body>: sertarul trebuie să fie peste TOT, indiferent de ancestorii
  // cu transform/backdrop-filter (care captează position:fixed).
  return createPortal(
    <div className="drawer-layer" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="settings-drawer" role="dialog" aria-label="Setările site-ului" data-tv-escape="true">
        <div className="drawer-head">
          <h2>Setări</h2>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Închide setările" data-tv-focus>
            <X size={16} aria-hidden />
            <span>Închide</span>
          </button>
        </div>
        <div className="drawer-quicknav" role="navigation" aria-label="Sari direct la secțiune">
          {[["sec-aspect", "Aspect"], ["sec-play", "Redare"], ["sec-controls", "Comenzi player"], ["sec-subs", "Subtitrări"]].map(([id, label]) => (
            <button key={id} type="button" className="drawer-quick" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })} data-tv-focus>
              {label}
            </button>
          ))}
        </div>
        <div className="drawer-body">
          {/* ---------------- Aspect (interfața site) ---------------- */}
          <section className="pref-section" id="sec-aspect">
            <h3>Aspect</h3>
            <p className="pref-section-desc">Paleta de culori și modul de prezentare al întregii interfețe.</p>

            <div className="pref-block">
              <span className="pref-block-label">Temă</span>
              <div className="pref-themes">
                {Object.keys(THEMES).map((name) => (
                  <button
                    key={name}
                    type="button"
                    className={`pref-theme ${site.theme === name && !site.customAccent ? "active" : ""}`}
                    style={{ ["--t-dot" as string]: THEMES[name][2] }}
                    onClick={() => setSite({ theme: name, customAccent: null })}
                    aria-label={`Temă ${themeNames[name]}`}
                    data-tv-focus
                  >
                    <span className="pref-theme-dot" aria-hidden />
                    <span className="pref-theme-name">{themeNames[name]}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="pref-accent-btn" onClick={() => setAccentOpen((v) => !v)} data-tv-focus>
                Accent personalizat {site.customAccent ? "activ" : ""}
              </button>
              {accentOpen && (
                <input
                  type="color"
                  className="pref-accent-input"
                  value={site.customAccent || THEMES[site.theme]?.[2] || "#7CB1FF"}
                  onChange={(e) => setSite({ customAccent: e.target.value })}
                  aria-label="Culoare accent personalizată"
                  data-tv-focus
                />
              )}
            </div>

            <div className="pref-block">
              <span className="pref-block-label">Stilul listei de episoade</span>
              <span className="pref-toggle-desc">Cum apar episoadele în meniul playerului.</span>
              <Chips
                options={[{ id: "carrousel", label: "Carusel" }, { id: "grid", label: "Grilă" }]}
                value={site.episodeViewStyle}
                onPick={(id) => setSite({ episodeViewStyle: id as SitePrefs["episodeViewStyle"] })}
              />
            </div>

            <div className="pref-block">
              <span className="pref-block-label">Modul de deschidere a detaliilor</span>
              <span className="pref-toggle-desc">Fereastră compactă peste catalog sau pagină întreagă.</span>
              <Chips
                options={[{ id: "page", label: "Pagină" }, { id: "modal", label: "Fereastră" }]}
                value={site.detailViewType}
                onPick={(id) => setSite({ detailViewType: id as SitePrefs["detailViewType"] })}
              />
            </div>

            <Toggle
              label="Logo mare în hero"
              description="Titlul din hero apare ca logo-ul oficial al filmului (unde există). Numele de pe postere rămân mereu vizibile."
              on={site.imageLogos}
              onToggle={() => setSite({ imageLogos: !site.imageLogos })}
            />
            <Toggle
              label="Trailers automate"
              description="Trailerul pornește singur pe paginile de detaliu."
              on={site.autoTrailers}
              onToggle={() => setSite({ autoTrailers: !site.autoTrailers })}
            />
            <Toggle
              label="Mod fără spoilere"
              description="Ascunde numele și descrierile episoadelor nevăzute."
              on={site.spoilerFree}
              onToggle={() => setSite({ spoilerFree: !site.spoilerFree })}
            />
            <Toggle
              label="Reducere mișcare"
              description="Dezactivează efectele și tranzițiile animate."
              on={site.reduceMotion}
              onToggle={() => setSite({ reduceMotion: !site.reduceMotion })}
            />
          </section>

          {/* ---------------- Redare (player) ---------------- */}
          <section className="pref-section" id="sec-play">
            <h3>Redare</h3>
            <p className="pref-section-desc">Comportamentul playerului la terminarea episoadelor și la salturi.</p>
            <Toggle
              label="Autoplay (episodul următor)"
              description="Trece automat la episodul următor când unul se termină. Video-urile pornesc oricum singure."
              on={player.autoNext}
              onToggle={() => setPlayer({ autoNext: !player.autoNext })}
            />
            <Toggle
              label="Săritură automată a intro-ului"
              description="Sare peste intro (primele ~95 s) la episoade, fără buton."
              on={site.autoSkipIntro}
              onToggle={() => setSite({ autoSkipIntro: !site.autoSkipIntro })}
            />
            <div className="pref-block">
              <span className="pref-block-label">Timpul de salt</span>
              <span className="pref-toggle-desc">Cât sare înainte/înapoi cu săgețile și butoanele.</span>
              <Chips
                options={SEEK_SECONDS.map((s) => ({ id: String(s), label: `${s} s` }))}
                value={String(player.seekSeconds)}
                onPick={(id) => setPlayer({ seekSeconds: Number(id) as PlayerSettings["seekSeconds"] })}
              />
            </div>
          </section>

          {/* ---------------- Comenzi player ---------------- */}
          <section className="pref-section" id="sec-controls">
            <h3>Comenzile playerului</h3>
            <p className="pref-section-desc">Ascunde butoanele pe care nu le folosești din bara playerului.</p>
            <div className="pref-controls">
              {CONTROL_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`pref-control ${player.controls.includes(key) ? "on" : ""}`}
                  onClick={() => {
                    const next = player.controls.includes(key) ? player.controls.filter((k) => k !== key) : [...player.controls, key];
                    setPlayer({ controls: next.length ? next : [...CONTROL_KEYS] });
                  }}
                  aria-pressed={player.controls.includes(key)}
                  data-tv-focus
                >
                  {CONTROL_LABELS[key]}
                </button>
              ))}
            </div>
            <p className="pref-note">Gruparea rămâne fixă (stânga: redare/salt; dreapta: funcții) — butoanele dezactivate dispar complet.</p>
          </section>

          {/* ---------------- Subtitrări ---------------- */}
          <section className="pref-section" id="sec-subs">
            <h3>Subtitrări</h3>
            <p className="pref-section-desc">Selectarea automată și aspectul textului.</p>
            <Toggle
              label="Subtitrări automate"
              description="Alege singur subtitrările în limba ta preferată când există. Româna rămâne prioritară."
              on={player.autoCaptions}
              onToggle={() => setPlayer({ autoCaptions: !player.autoCaptions })}
            />
            <div className="pref-block">
              <span className="pref-block-label">Font</span>
              <Chips options={fontOptions} value={player.captionFont} onPick={(id) => setPlayer({ captionFont: id as PlayerSettings["captionFont"] })} />
            </div>
            <div className="pref-block">
              <span className="pref-block-label">Mărimea textului</span>
              <Chips
                options={[75, 100, 125, 150, 200].map((s) => ({ id: String(s), label: `${s}%` }))}
                value={String(player.captionSize)}
                onPick={(id) => setPlayer({ captionSize: Number(id) as PlayerSettings["captionSize"] })}
              />
            </div>
            <div className="pref-block">
              <span className="pref-block-label">Culoarea textului</span>
              <Chips
                options={[
                  { id: "white", label: "Alb" }, { id: "yellow", label: "Galben" },
                  { id: "cyan", label: "Cyan" }, { id: "magenta", label: "Magenta" },
                ]}
                value={player.captionColor}
                onPick={(id) => setPlayer({ captionColor: id as PlayerSettings["captionColor"] })}
              />
            </div>
            <Toggle
              label="Blur de fundal (glow)"
              description="Un contur moale pentru lizibilitatea subtitrărilor."
              on={player.captionGlow}
              onToggle={() => setPlayer({ captionGlow: !player.captionGlow })}
            />
          </section>

          <p className="pref-note">Setările se salvează instant, per profil, pe acest dispozitiv.</p>
        </div>
      </aside>
    </div>,
    document.body
  );
}
