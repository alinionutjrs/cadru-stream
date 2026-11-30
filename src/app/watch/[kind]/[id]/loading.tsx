export default function Loading() {
  return (
    <div className="page" role="status" aria-label="Se încarcă playerul" style={{ padding: "0 4vw" }}>
      <div className="nf-skel-card wide" style={{ width: "100%", flex: "none" }} />
      <span className="nf-skel-line w70" style={{ marginTop: 18, display: "block" }} />
      <span className="nf-skel-line w40" style={{ marginTop: 10, display: "block" }} />
    </div>
  );
}
