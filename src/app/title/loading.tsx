export default function Loading() {
  return (
    <div className="page-title" role="status" aria-label="Se încarcă" style={{ padding: "0 4vw" }}>
      <div className="nf-skel-hero" style={{ minHeight: "45vh", borderRadius: 12 }}>
        <div className="nf-skel-hero-body">
          <span className="nf-skel-line w70" />
          <span className="nf-skel-line w40" />
        </div>
      </div>
    </div>
  );
}
