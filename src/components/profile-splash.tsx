"use client";

import { useEffect, useState } from "react";

import { useActiveProfile } from "@/lib/storage/hooks";

const PALETTE = ["#e50914", "#0071eb", "#f5b50a", "#1abc9c", "#9b59b6", "#e67e22", "#2ecc71", "#e91e63"];

/**
 * Splash „Cine se uită?" (semnătura Netflix): apare DOAR când există ≥2 profiluri
 * și nu s-a făcut o alegere în sesiunea curentă (sessionStorage). Cu un singur
 * profil (implicit) sau în testele e2e nu apare deloc — zero fricțiune.
 */
export function ProfileSplash() {
  const profile = useActiveProfile();
  const [hidden, setHidden] = useState(true); // SSR-safe: pornim ascuns, fără flash

  useEffect(() => {
    let chosen = false;
    try {
      chosen = sessionStorage.getItem("cadru-next.profile-chosen") === "1";
    } catch {
      chosen = false;
    }
    setHidden(chosen || profile.profiles.length < 2);
  }, [profile.profiles.length]);

  if (hidden) return null;

  const pick = (id: string) => {
    try {
      sessionStorage.setItem("cadru-next.profile-chosen", "1");
    } catch {
      /* sesiune indisponibilă — splash-ul dispare doar până la reload */
    }
    profile.setProfile(id);
    setHidden(true);
  };

  return (
    <div className="profile-splash" role="dialog" aria-label="Cine se uită?">
      <h1>Cine se uită?</h1>
      <div className="splash-avatars">
        {profile.profiles.map((p, i) => (
          <button key={p.id} type="button" className="splash-avatar" onClick={() => pick(p.id)} data-tv-focus>
            <span className="splash-face" style={{ background: PALETTE[i % PALETTE.length] }} aria-hidden>
              {p.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="splash-name">{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
