"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { VzPostDetail } from "@/lib/veziaici";

/**
 * Player VeziAici: iframe-ul public al sursei alese (Server 1/2/…),
 * cu comutare între oglinderi — identic cu selectorul de Surse din playerul nostru.
 */
export default function RoTvPlayPage({ params }: { params: Promise<{ id: string }> }) {
  const [postId, setPostId] = useState<number>(0);
  const [detail, setDetail] = useState<VzPostDetail | null>(null);
  const [serverIdx, setServerIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { id } = await params;
      setPostId(Number(id));
    })();
  }, [params]);

  useEffect(() => {
    if (!postId) return;
    setLoading(true);
    setError(null);
    fetch(`/api/veziaici?mode=post&id=${postId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.servers?.length) setDetail(d as VzPostDetail);
        else setError(d?.error || "Niciun player disponibil pentru acest episod.");
      })
      .catch(() => setError("veziaici.net nu a răspuns. Încearcă mai târziu."))
      .finally(() => setLoading(false));
  }, [postId]);

  const server = detail?.servers[serverIdx];

  return (
    <div className="page-explore ro-tv-play-page">
      {loading ? (
        <p className="empty-note">Se încarcă episodul…</p>
      ) : error ? (
        <>
          <p className="empty-note">{error}</p>
          {detail?.link && (
            <a className="btn glass ro-tv-open" href={detail.link} target="_blank" rel="noreferrer" data-tv-focus>Deschide pe veziaici.net ↗</a>
          )}
        </>
      ) : (
        <>
          <div className="ro-tv-play-head">
            <Link href="/ro-tv" className="ro-tv-back" data-tv-focus>← Emisiuni</Link>
            <div>
              <h1 className="ro-tv-play-title">{detail?.title}</h1>
              <span className="ro-tv-ep-date">Sursă: VeziAici.NET · {detail?.date ? new Date(detail.date).toLocaleDateString("ro-RO") : ""}</span>
            </div>
          </div>

          <div className="ro-tv-player-box">
            {server && (
              <iframe
                key={server.url}
                src={server.url}
                className="ro-tv-iframe"
                allowFullScreen
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                referrerPolicy="no-referrer"
                title={detail?.title || "Player VeziAici"}
              />
            )}
          </div>

          {detail && detail.servers.length > 1 && (
            <div className="ro-tv-servers" role="tablist" aria-label="Servere disponibile">
              {detail.servers.map((s, i) => (
                <button
                  key={s.url}
                  type="button"
                  role="tab"
                  aria-selected={i === serverIdx}
                  className={`settings-chip ${i === serverIdx ? "active" : ""}`}
                  onClick={() => setServerIdx(i)}
                  data-tv-focus
                >
                  Server {i + 1} · {s.label}
                </button>
              ))}
            </div>
          )}

          <p className="ro-tv-note">
            Player-ele aparțin surselor originale (VK Video, Vidmoly etc.); CADRU nu găzduiește fișiere media.
            Dacă un server nu merge, comută pe altul sau{" "}
            {detail?.link && <a href={detail.link} target="_blank" rel="noreferrer">deschide episodul pe veziaici.net ↗</a>}
          </p>
        </>
      )}
    </div>
  );
}
