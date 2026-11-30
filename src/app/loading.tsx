export default function Loading() {
  return (
    <div className="page-home" role="status" aria-label="Se încarcă">
      <div className="hero nf-skel-hero" aria-hidden>
        <div className="nf-skel-hero-body">
          <span className="nf-skel-line w40" />
          <span className="nf-skel-line w70" />
          <span className="nf-skel-line w25" />
        </div>
      </div>
      <div className="page-home-rows">
        <section className="row nf-skel-row" aria-hidden>
          <div className="row-head"><span className="nf-skel-line w40" /></div>
          <div className="nf-skel-cards">
            {Array.from({ length: 7 }).map((_, i) => (
              <span key={i} className={`nf-skel-card ${i % 2 ? "wide" : ""}`} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
