# Politica de securitate

**🇷🇴 Română** · [🇬🇧 English](SECURITY.en.md)

## Raportare vulnerabilități

Dacă descoperi o vulnerabilitate de securitate, **NU deschide un issue public**.

Folosește [raportarea privată de securitate GitHub](https://github.com/alinionutjrs/cadru-stream/security/advisories/new) sau scrie la **contact@cadru.stream**.

Răspundem în general în 72 de ore și lucrăm cu raportorul pentru un credit public odată cu fix-ul.

## Ce se acceptă pentru raportare

- Escapare de sandbox sau XSS în interfață
- Exfiltrare de secrete sau chei API din client
- Bypass-ul semnăturii HMAC de pe proxy-urile media (`/api/proxy/*`)
- Rate limiting ineficient sau abuzabil pe API-urile publice
- Leaks de date între profilurile locale

## Ce NU se acceptă

- Probleme în serviciile terțe consumate (TMDB, CDN-uri de player, agregatoare de subtitrări) — raportează-le operatorilor lor
- Testare automată agresivă care degradează serviciile terțe sau infrastructura demo
- Cereri de plată în schimbul detaliilor

## Practici din proiect

- **Chei API și semnare exclusiv server-side** (`TMDB_API_KEY`, `MEDIA_SIGNING_SECRET` — target production/preview pe Vercel, niciodată în repo sau în bundle-ul de client)
- Proxy-urile media (`playlist`, `seg`, `sub`) verifică **semnătură HMAC + expirare** per URL
- `/api/telemetry` (singura mutație) este **rate-limitată** (120 req/min/IP) cu payload validat
- Headers de securitate: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS preload
- Scanare automată anti-secrets pe chunk-urile de client în cadrul auditurilor e2e
