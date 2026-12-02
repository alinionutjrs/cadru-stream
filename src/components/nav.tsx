"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Settings2, SlidersHorizontal, Tv, UserRound, X } from "lucide-react";
import { enableTvNavigation } from "@/lib/tv";

import { useActiveProfile, useStorageField } from "@/lib/storage/hooks";
import { applyTheme, normalizePreferences } from "@/lib/storage/preferences";
import { InstantSearch } from "./instant-search";
import { SettingsDrawer } from "./settings-drawer";
import { Brand } from "./brand";

const LINKS = [
  { href: "/", label: "Acasă" },
  { href: "/explore?type=movie", label: "Filme" },
  { href: "/explore?type=tv", label: "Seriale" },
  { href: "/nou", label: "Nou & Popular" },
  { href: "/ro-tv", label: "Emisiuni RO" },
  { href: "/watchlist", label: "Lista mea" },
];

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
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

  // Închide portalul la navigare, la click în afară și la Escape
  useEffect(() => { setPortalOpen(false); }, [pathname]);
  useEffect(() => {
    if (!portalOpen) return;
    const onPointer = (e: PointerEvent) => {
      const anchor = document.querySelector(".nav-portal-anchor");
      if (anchor && !anchor.contains(e.target as Node)) setPortalOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPortalOpen(false); };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [portalOpen]);

  // Comutarea Mod TV: activează motorul D-pad și du utilizatorul în /tv (sau înapoi în site)
  const toggleTvMode = () => {
    const next = !preferences.tvMode;
    setPrefs({ ...preferences, tvMode: next });
    document.documentElement.classList.toggle("tv-mode", next);
    if (next) enableTvNavigation();
    router.push(next ? "/tv" : "/");
  };

  const activeProfileName = profile.profiles.find((p) => p.id === profile.active)?.name || "Profil";
  const isWatchPage = pathname?.startsWith("/watch");

  // Tipul din query (?type=movie/tv) — ca Films/TV Shows să nu fie ambele active pe /explore
  const [navType, setNavType] = useState<string | null>(null);
  useEffect(() => {
    setNavType(new URLSearchParams(window.location.search).get("type"));
  }, [pathname]);
  const linkActive = (href: string) => {
    if (href === "/") return pathname === "/";
    const [base, qs] = href.split("?");
    if (!pathname?.startsWith(base)) return false;
    const linkType = new URLSearchParams(qs || "").get("type");
    return linkType ? linkType === (navType || "") : true;
  };

  // NU pune sertarul în interiorul <header>: backdrop-filter-ul header-ului creează
  // un containing block pentru elementele position:fixed și sertarul ar fi prins în bara de navigare.
  return (
    <>
    <header className={`site-nav ${scrolled || isWatchPage ? "scrolled" : ""}`}>
      <div className="nav-inner">
        <Link href="/" className="nav-logo" aria-label="CADRU — acasă">
          <Brand />
        </Link>
        <div className="nav-pill">
          <nav className="nav-links" aria-label="Navigare principală">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} className={`nav-link ${linkActive(link.href) ? "active" : ""}`} data-tv-focus>
                {link.label}
              </Link>
            ))}
          </nav>
          <span className="nav-pill-sep" aria-hidden />
          <InstantSearch />
          <button
            type="button"
            className={`nav-chip ${preferences.tvMode ? "on" : ""}`}
            onClick={toggleTvMode}
            aria-pressed={preferences.tvMode}
            title="Mod TV (navigare telecomandă)"
            data-tv-focus
          >
            <Tv size={16} aria-hidden />
            <span className="sr-only">Mod TV</span>
          </button>
          <button
            type="button"
            className="nav-chip nav-chip-settings"
            onClick={() => { setPortalOpen(false); setDrawerOpen(true); }}
            aria-haspopup="dialog"
            title="Setări — aspect, redare, subtitrări"
            data-tv-focus
          >
            <SlidersHorizontal size={16} aria-hidden />
            <span className="sr-only">Setări</span>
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
              <Settings2 size={16} aria-hidden />
              <span className="nav-chip-label">{activeProfileName}</span>
            </button>
            {portalOpen && (
              <div className="portal-menu" role="menu" aria-label="Meniul principal" data-tv-escape="true">
                <div className="portal-profiles">
                  <span className="portal-label">Navigare</span>
                  {LINKS.map((link) => (
                    <Link key={`portal-${link.href}`} href={link.href} role="menuitem" className="portal-item" data-tv-focus>
                      {link.label}
                    </Link>
                  ))}
                </div>
                <div className="portal-sep" aria-hidden />
                <div className="portal-profiles">
                  <span className="portal-label">Profiluri</span>

                  {profile.profiles.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="menuitem"
                      className={`portal-item profile ${p.id === profile.active ? "active" : ""}`}
                      onClick={() => { try { sessionStorage.setItem("cadru-next.profile-chosen", "1"); } catch { /* sesiune indisponibilă */ } profile.setProfile(p.id); setPortalOpen(false); }}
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

export { Search, UserRound };
