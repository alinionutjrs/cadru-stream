import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page-error">
      <h1>Pagina nu există</h1>
      <p className="note">Titlul sau adresa căutată nu a fost găsită.</p>
      <Link href="/" className="btn primary">Înapoi acasă</Link>
    </div>
  );
}
