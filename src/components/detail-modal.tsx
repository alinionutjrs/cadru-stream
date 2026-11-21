"use client";

/**
 * Fereastră compactă de detaliu (mod „Fereastră" din Setări, ca la cinejoy):
 * se deschide peste catalog la click pe un card, cu Redare + link spre pagina completă.
 */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Play, X } from "lucide-react";

interface ModalData {
  title: string;
  overview: string;
  backdrop_path: string | null;
  poster_path: string | null;
  release_date?: string;
  vote_average?: number;
  runtime?: number | null;
  genres?: string[];
}

export function DetailModal({ kind, id, onClose }: { kind: string; id: string | number; onClose: () => void }) {
  const [data, setData] = useState<ModalData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    fetch(`/api/title?type=${kind}&id=${id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("fail"))))
      .then((d: { item: ModalData; genres?: { name: string }[] }) => {
        if (!alive) return;
        setData({
          title: d.item.title,
          overview: d.item.overview || "",
          backdrop_path: d.item.backdrop_path,
          poster_path: d.item.poster_path,
          release_date: d.item.release_date,
          vote_average: d.item.vote_average,
          runtime: d.item.runtime ?? null,
          genres: (d.genres || []).map((g) => g.name).slice(0, 3),
        });
      })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [kind, id]);

  return createPortal(
    <div className="drawer-layer modal-layer" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="detail-modal" role="dialog" aria-label="Detalii titlu" data-tv-escape="true">
        <button type="button" className="drawer-close modal-close" onClick={onClose} aria-label="Închide detaliile" data-tv-focus>
          <X size={18} aria-hidden />
        </button>
        {failed && <p className="menu-note">Detaliile nu au putut fi încărcate. Deschide pagina completă.</p>}
        {data && (
          <>
            <div className="modal-backdrop">
              {data.backdrop_path && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`https://image.tmdb.org/t/p/w780${data.backdrop_path}`} alt="" />
              )}
              <div className="modal-shade" aria-hidden />
              <h3 className="modal-title">{data.title}</h3>
            </div>
            <div className="modal-body">
              <p className="modal-meta">
                {data.release_date?.slice(0, 4) || "—"}
                {typeof data.vote_average === "number" && data.vote_average > 0 ? ` · ${data.vote_average.toFixed(1)} ★` : ""}
                {data.runtime ? ` · ${data.runtime} min` : ""}
                {data.genres?.length ? ` · ${data.genres.join(", ")}` : ""}
              </p>
              <p className="modal-overview">{data.overview.slice(0, 420) || "Descriere indisponibilă."}</p>
              <div className="modal-actions">
                <Link href={`/watch/${kind}/${id}`} className="tvos-btn primary modal-btn" data-tv-focus>
                  <Play size={16} aria-hidden /> Redare
                </Link>
                <Link href={`/watch/${kind}/${id}`} className="tvos-btn glass modal-btn" data-tv-focus>
                  Pagina completă
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
