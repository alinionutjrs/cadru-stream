"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Search, Tv, UserRound, X } from "lucide-react";

import { useActiveProfile, useStorageField } from "@/lib/storage/hooks";
import { normalizePreferences } from "@/lib/storage/preferences";
import { InstantSearch } from "./instant-search";

const LINKS = [
  { href: "/", label: "Acasă" },
  { href: "/explore?type=movie", label: "Filme" },
  { href: "/explore?type=tv", label: "Seriale" },
  { href: "/calendar", label: "Calendar" },
  { href: "/watchlist", label: "Lista mea" },
  { href: "/history", label: "Istoric" },
];

export function Nav() {
  const pathname = usePathname();
  const profile = useActiveProfile();
  const [prefs, setPrefs] = useStorageField<Record<string, unknown>>("cadru-next.preferences");
  const preferences = useMemo(() => normalizePreferences(prefs), [prefs]);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const activeProfileName = profile.profiles.find((p) => p.id === profile.active)?.name || "Profil";
  const isWatchPage = pathname?.startsWith("/watch");

  return (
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
          <Link href="/settings" className="nav-chip" title={`Profil: ${activeProfileName}`} data-tv-focus>
            <UserRound size={16} aria-hidden />
            <span className="nav-chip-label">{activeProfileName}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function CloseIcon() {
  return <X size={16} />;
}

export { Search };
