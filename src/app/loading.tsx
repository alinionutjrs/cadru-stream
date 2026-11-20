export default function Loading() {
  return (
    <div className="page-loading" role="status" aria-label="Se încarcă">
      <span className="player-spinner" aria-hidden />
      <p>Se încarcă…</p>
    </div>
  );
}
