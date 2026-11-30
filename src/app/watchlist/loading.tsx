export default function Loading() {
  return (
    <div className="page" role="status" aria-label="Se încarcă" style={{ padding: "0 4vw" }}>
      <span className="nf-skel-line w40" style={{ marginTop: 24, display: "block" }} />
      <div className="nf-skel-cards" style={{ marginTop: 20 }}>
        {Array.from({ length: 12 }).map((_, i) => (
          <span key={i} className={`nf-skel-card ${i % 3 === 2 ? "wide" : ""}`} />
        ))}
      </div>
    </div>
  );
}
