"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";

/** Buton „Distribuie": Web Share API cu fallback la copierea link-ului. */
export function ShareButton({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      throw new Error("no-share");
    } catch (err) {
      if (err instanceof Error && err.message === "no-share") {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2200);
        } catch {
          /* clipboard refuzat — ignori */
        }
      }
    }
  };

  return (
    <button type="button" className="title-share" data-tv-focus onClick={share} aria-label={`Distribuie ${title}`}>
      {copied ? <Check size={16} aria-hidden /> : <Share2 size={16} aria-hidden />}
      {copied ? "Link copiat!" : "Distribuie"}
    </button>
  );
}
