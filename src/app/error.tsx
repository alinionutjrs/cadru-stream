"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="page-error">
      <h1>Ceva nu a funcționat</h1>
      <p className="note">Eroare: {error.message.slice(0, 160)}</p>
      <button type="button" className="btn primary" onClick={reset}>Încearcă din nou</button>
    </div>
  );
}
