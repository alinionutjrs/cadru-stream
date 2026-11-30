"use client";

/**
 * PWA boot: înregistrează service worker-ul și afișează un buton discret
 * „Instalează" când browserul permite instalarea aplicației (desktop + Android).
 * Pe iOS instalarea se face din Safari: Share → Add to Home Screen.
 */
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function PwaBoot() {
  const [installEvt, setInstallEvt] = useState<InstallEvent | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
    try {
      if (localStorage.getItem("cadru-next.pwa-dismissed") === "1") return;
    } catch {}
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as InstallEvent);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const onInstalled = () => setHidden(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!installEvt || hidden) return null;
  return (
    <button
      type="button"
      className="pwa-install"
      aria-label="Instalează aplicația CADRU STREAM pe acest dispozitiv"
      onClick={async () => {
        try {
          await installEvt.prompt();
          await installEvt.userChoice;
        } catch {}
        setHidden(true);
      }}
    >
      <span aria-hidden>📱</span> Instalează aplicația
      <span
        className="pwa-install-close"
        aria-label="Ascunde"
        role="button"
        tabIndex={-1}
        onClick={(e) => {
          e.stopPropagation();
          try { localStorage.setItem("cadru-next.pwa-dismissed", "1"); } catch {}
          setHidden(true);
        }}
      >
        ×
      </span>
    </button>
  );
}
