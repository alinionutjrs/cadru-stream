# Contributing guide

🇷🇴 [Română](CONTRIBUTING.md) · **🇬🇧 English**

Thanks for wanting to contribute to **CADRU STREAM**! 🎬

## Getting started

1. **Fork** + **branch** from `main`: `git checkout -b feature/your-name`
2. Keep commits small, with descriptive messages (Romanian or English)
3. Open a PR using the [template](.github/PULL_REQUEST_TEMPLATE.md)

## Local environment

```bash
npm ci          # exact dependencies
npm run dev     # dev server on :3000
npm test        # unit tests (node:test)
npm run typecheck
npm run build
```

Environment variables (`.env.local`, do NOT commit it):

| Variable | Required | Description |
|---|---|---|
| `TMDB_API_KEY` | yes | catalog metadata (themoviedb.org) |
| `MEDIA_SIGNING_SECRET` | recommended | HMAC secret for the media proxies; generate: `openssl rand -hex 32` |

## Ground rules

1. **Zero secrets in the repo or client code.** Keys live only in server-side env vars.
2. **Mobile with no overflow** — every visual change is tested at 390px.
3. **TV mode keeps working** — `/tv` with D-pad navigation and visible focus (`data-tv-focus`).
4. **Romanian subtitles stay prioritized** — any player change keeps RO-first.
5. **Streaming sources only change in `src/lib/servers.ts`** with verified integrity (`urlIntegrityOk: true`).
6. e2e suites (`scripts/e2e-*.mjs`) run **sequentially** — parallel Playwright on the same environment produces false results.

## Style

- Strict TypeScript, no new `any`
- Client components only where interactivity is needed
- CSS in `globals.css` + theme files (`netflix.css`, `settings-exit.css`), with `--cj-*` variables
- Interface copy in Romanian

## Vulnerabilities

Do NOT open public issues for security matters — see [SECURITY.md](SECURITY.md).
