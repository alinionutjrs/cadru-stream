"use client";

import { useEffect, useState } from "react";
import { detectTvEnvironment } from "@/lib/tv";
import { tvPlatformLabel } from "@/lib/tv-keys";

/** Pe browsere TV, pagina principală trimite o dată pe sesiune în Mod TV (/tv). */
export function TvLanding() {
  useEffect(() => {
    try {
      if (!detectTvEnvironment()) return;
      if (sessionStorage.getItem("cadru-tv-landing") === "1") return;
      sessionStorage.setItem("cadru-tv-landing", "1");
      window.location.replace("/tv");
    } catch {
      // sessionStorage indisponibil — nu forțăm redirecționarea
    }
  }, []);
  return null;
}

/** Ascunde navigarea globală și footer-ul pe ruta /tv (experiență dedicată, ecran complet). */
export function TvImmersion() {
  useEffect(() => {
    document.body.classList.add("tv-immersion");
    return () => document.body.classList.remove("tv-immersion");
  }, []);
  return null;
}

/** Badge cu platforma TV detectată după user-agent. */
export function TvPlatformBadge() {
  const [label, setLabel] = useState("");
  useEffect(() => {
    try {
      setLabel(tvPlatformLabel(navigator.userAgent));
    } catch {
      // UA indisponibil
    }
  }, []);
  if (!label) return null;
  return <span className="tvos-platform">{label} · mod TV</span>;
}
