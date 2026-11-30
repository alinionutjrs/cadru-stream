import Link from "next/link";

export const metadata = { title: "Offline — CADRU STREAM" };

/** Pagina de fallback afișată de service worker când dispozitivul e offline. */
export default function OfflinePage() {
  return (
    <div
      style={{
        minHeight: "70vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        textAlign: "center",
        padding: 24,
      }}
    >
      <div style={{ fontSize: 44 }} aria-hidden>
        📵
      </div>
      <h1 className="page-title">Ești offline</h1>
      <p style={{ color: "var(--cj-text-dim, #9C9C9C)", maxWidth: 460 }}>
        CADRU STREAM nu are conexiune la internet momentan. Paginile vizitate recent și
        posterele din catalog rămân disponibile din cache; restul se reîncarcă automat
        când revine conexiunea.
      </p>
      <Link
        href="/"
        className="btn primary"
        style={{ marginTop: 8 }}
        data-tv-focus
      >
        Reîncearcă
      </Link>
    </div>
  );
}
