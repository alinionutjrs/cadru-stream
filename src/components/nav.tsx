"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Search, Settings2, Tv, UserRound, X } from "lucide-react";

import { useActiveProfile, useStorageField } from "@/lib/storage/hooks";
import { applyTheme, normalizePreferences } from "@/lib/storage/preferences";
import { InstantSearch } from "./instant-search";
import { SettingsDrawer } from "./settings-drawer";

const LINKS = [
  { href: "/", label: "Acasă" },
  { href: "/explore?type=movie", label: "Filme" },
  { href: "/explore?type=tv", label: "Seriale" },
  { href: "/watchlist", label: "Lista mea" },
];

export function Nav() {
  const pathname = usePathname();
  const profile = useActiveProfile();
  const [prefs, setPrefs] = useStorageField<Record<string, unknown>>("cadru-next.preferences");
  const preferences = useMemo(() => normalizePreferences(prefs), [prefs]);
  const [scrolled, setScrolled] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Efecte globale ale preferințelor (clase pe <html>) — folosite de CSS în toată aplicația
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("reduce-motion", preferences.reduceMotion);
    root.classList.toggle("image-logos", preferences.imageLogos);
    root.classList.toggle("spoiler-free", preferences.spoilerFree);
    applyTheme(preferences);
  }, [preferences]);

  // Închide portalul la navigare
  useEffect(() => { setPortalOpen(false); }, [pathname]);

  const activeProfileName = profile.profiles.find((p) => p.id === profile.active)?.name || "Profil";
  const isWatchPage = pathname?.startsWith("/watch");

  // NU pune sertarul în interiorul <header>: backdrop-filter-ul header-ului creează
  // un containing block pentru elementele position:fixed și sertarul ar fi prins în bara de navigare.
  return (
    <>
    <header className={`site-nav ${scrolled || isWatchPage ? "scrolled" : ""}`}>
      <div className="nav-inner">
        <Link href="/" className="nav-logo" aria-label="Cadru — acasă">
          CADRU
        </Link>
        <nav className="nav-links" aria-label="Navigare principală">
          {LINKS.map((link) => {
            const active = link.href === "/" ? pathname === "/" : pathname?.startsWith(link.href.split("?")[0]);
            return (
              <Link key={link.href} href={link.href} className={`nav-link ${active ? "active" : ""}`} data-tv-focus>
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="nav-actions">
          <InstantSearch />
          <button
            type="button"
            className={`nav-chip ${preferences.tvMode ? "on" : ""}`}
            onClick={() => setPrefs({ ...preferences, tvMode: !preferences.tvMode })}
            aria-pressed={preferences.tvMode}
            title="Mod TV (navigare telecomandă)"
            data-tv-focus
          >
            <Tv size={16} aria-hidden />
            <span className="sr-only">Mod TV</span>
          </button>
          <div className="nav-portal-anchor">
            <button
              type="button"
              className={`nav-chip ${portalOpen ? "open" : ""}`}
              onClick={() => setPortalOpen((v) => !v)}
              aria-expanded={portalOpen}
              aria-haspopup="menu"
              title={`Meniu: profilul ${activeProfileName}, setări, istoric, calendar, shorts`}
              data-tv-focus
            >
              <UserRound size={16} aria-hidden />
              <span className="nav-chip-label">{activeProfileName}</span>
            </button>
            {portalOpen && (
              <div className="portal-menu" role="menu" aria-label="Meniul principal" data-tv-escape="true">
                <div className="portal-profiles">
                  <span className="portal-label">Profiluri</span>
                  {profile.profiles.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="menuitem"
                      className={`portal-item profile ${p.id === profile.active ? "active" : ""}`}
                      onClick={() => { profile.setProfile(p.id); setPortalOpen(false); }}
                      data-tv-focus
                    >
                      {p.name}
                    </button>
                  ))}
                  <Link href="/settings" role="menuitem" className="portal-item" data-tv-focus>Gestionează profilurile</Link>
                </div>
                <div className="portal-sep" aria-hidden />
                <button type="button" role="menuitem" className="portal-item" onClick={() => { setPortalOpen(false); setDrawerOpen(true); }} data-tv-focus>
                  <Settings2 size={15} aria-hidden /> Setări
                </button>
                <Link href="/history" role="menuitem" className="portal-item" data-tv-focus>Istoric vizionare</Link>
                <Link href="/calendar" role="menuitem" className="portal-item" data-tv-focus>Calendar</Link>
                <Link href="/shorts" role="menuitem" className="portal-item" data-tv-focus>Shorts</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
    <SettingsDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}

export function CloseIcon() {
  return <X size={16} />;
}

export { Search };
