# Security policy

🇷🇴 [Română](SECURITY.md) · **🇬🇧 English**

## Reporting vulnerabilities

If you discover a security vulnerability, **do NOT open a public issue**.

Use [GitHub private security reporting](https://github.com/alinionutjrs/cadru-stream/security/advisories/new) or email **contact@cadru.stream**.

We generally respond within 72 hours and work with the reporter for public credit alongside the fix.

## In scope

- Sandbox escape or XSS in the interface
- Secret or API key exfiltration from the client
- Bypassing the HMAC signature on the media proxies (`/api/proxy/*`)
- Ineffective or abusable rate limiting on public APIs
- Data leaks between local profiles

## Out of scope

- Issues in third-party services consumed by the app (TMDB, player CDNs, subtitle aggregators) — report those to their operators
- Aggressive automated testing that degrades third-party services or the demo infrastructure
- Payment demands in exchange for details

## Project practices

- **API keys and signing are server-side only** (`TMDB_API_KEY`, `MEDIA_SIGNING_SECRET` — production/preview targets on Vercel, never in the repo or client bundles)
- Media proxies (`playlist`, `seg`, `sub`) verify an **HMAC signature + expiration** per URL
- `/api/telemetry` (the only mutation) is **rate-limited** (120 req/min/IP) with validated payloads
- Security headers: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS preload
- Automated anti-secret scanning on client bundles during e2e audits
