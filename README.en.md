<div align="center">

[🇷🇴 Română](README.md) · **🇬🇧 English**

</div>

<div align="center">

# 🎬 CADRU STREAM

**A premium movie & TV streaming platform — Netflix-style interface, multi-source Romanian subtitles, TV mode, and multi-profile support.**

[![CI](https://github.com/alinionutjrs/cadru-stream/actions/workflows/ci.yml/badge.svg)](https://github.com/alinionutjrs/cadru-stream/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-black)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.3-blue)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)](https://www.typescriptlang.org)
[![Deploy](https://img.shields.io/badge/deploy-Vercel-black)](https://vercel.com)

**Live demo → [cadru-stream.vercel.app](https://cadru-stream.vercel.app)**

![CADRU STREAM — Netflix interface](docs/screenshots/home-netflix.png)

</div>

---

## ✨ Features

- 🎥 **Cinematic player** — Apple TV style, glass controls, picture-in-picture, fullscreen, playback speed, sleep timer, skip intro
- 🇷🇴 **Multi-source Romanian subtitles** — aggregated from public sources with RO priority, fine sync tuning (offset + drift), full styling (font, size, color, glow)
- 🖥️ **TV mode** — remote-control navigation (spatial D-pad), webOS keys (back 461, play/pause 415), enlarged visible focus, dedicated interface at `/tv`
- 🇷🇴 **Romanian shows** — live catalog from [VeziAici.NET](https://veziaici.net) (Survivor, Asia Express, Las Fierbinți, Chefi la Cuțite and many more)
- ⚡ **Instant loading** — Suspense-streamed home (instant shell, rows stream in as data arrives) with skeletons on every route, zero layout shift
- 🌓 **Netflix interface by default** — card hover zoom, cinematic hero, solid nav — plus 11 CADRU themes and custom accent colors
- 👤 **Multiple profiles** — separate history, progress, watchlist, and settings per profile, with JSON backup/export
- 🔀 **Multiple servers with failover** — native Wing (HKDF lumen-gate), Vidora, VidSrc, AutoEmbed and more, with instant switching
- 🎧 **Sync to Audio** — sync subtitles to the audio track with one click
- 📱 **Mobile-first** — no horizontal overflow, bottom-sheet drawer, portal drawers
- ⚙️ **Real settings** — every option in settings has an immediate, visible effect (19 automated e2e checks)

## 🖼️ Screenshots

| Desktop (Netflix theme) | Mobile | TV mode |
|---|---|---|
| ![Desktop](docs/screenshots/home-netflix.png) | ![Mobile](docs/screenshots/mobil-netflix.png) | ![TV mode](docs/screenshots/mod-tv.png) |

## 🧰 Tech stack

| Layer | Choice |
|---|---|
| Framework | [Next.js 15.5](https://nextjs.org) (App Router, React Server Components) |
| UI | [React 19.3](https://react.dev), pure CSS with `--cj-*` tokens (zero CSS dependencies) |
| Language | TypeScript 5.9 (strict) |
| Video | [hls.js 1.7.4](https://github.com/video-dev/hls.js/) + iframe embeds with failover |
| Data | TMDB (metadata), AniList (anime), VeziAici.NET (RO shows), public subtitle aggregators |
| Testing | `node:test` (unit) + [Playwright](https://playwright.dev) (e2e: 9 suites, ~90 checks) |
| Deployment | [Vercel](https://vercel.com) |

## 🚀 Getting started

```bash
git clone https://github.com/alinionutjrs/cadru-stream.git
cd cadru-stream
npm ci
cp .env.example .env.local   # fill in the keys (see table below)
npm run dev                  # http://localhost:3000
```

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `TMDB_API_KEY` | ✅ yes | API key from [themoviedb.org](https://www.themoviedb.org/settings/api) (catalog metadata) |
| `MEDIA_SIGNING_SECRET` | recommended | HMAC secret for media proxy signatures — generate: `openssl rand -hex 32` |

> 🔒 Keys live **server-side only**. There are no secrets in the repo, client code, or bundles.

## ☁️ Deploy on Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Falinionutjrs%2Fcadru-stream&env=TMDB_API_KEY%2CMEDIA_SIGNING_SECRET&project-name=cadru-stream)

Or with the CLI: `npm i -g vercel && vercel`.

## 📺 LG webOS TV

Native compatibility: opened in the TV's browser, the site automatically switches to **TV mode**
(remote navigation, enlarged focus, webOS Back/Play/Pause/Stop/Rewind/FF keys).

TV mode uses the **Netflin theme** (CSS reimplementation of [ahza-code/Netflin](https://github.com/ahza-code/Netflin)):
black `#101010`, red only where it counts, uppercase tabs, skeleton pulse on posters, big zoomed focus.

Want a Launcher icon? The package in [`webos/`](webos/README.md) installs via LG Developer Mode
(`ares-package webos && ares-install …`) — it shows up as an app with a splash screen.

## 🧪 Testing

```bash
npm test                       # unit tests (node:test + tsx)
npm run typecheck              # tsc --noEmit
node scripts/e2e-flows.mjs     # full flows (Playwright)
node scripts/e2e-tvos.mjs      # TV mode — 16 webOS checks
node scripts/e2e-settings-functional.mjs   # every setting has a real effect — 19 checks
node scripts/e2e-rotv.mjs      # VeziAici.NET catalog + multi-server player
```

> Run e2e suites **sequentially** — parallel Playwright against the same environment produces false results.

## 📁 Project structure

```
src/
├── app/                  # App Router routes (home, /watch, /tv, /ro-tv, /shorts, /settings…)
│   ├── api/              # HMAC-signed proxies + APIs (tmdb, subtitles, veziaici…)
│   └── tv/               # TV mode (remote-control navigation)
├── components/           # UI: player, hero, cards, drawers, nav
│   └── player/           # CinemaPlayer — servers, subtitles, sync, sleep, party
├── lib/                  # logic: sources, signing, subtitles, sync, preferences
│   └── storage/          # profiles, watchlist, history, preferences
└── …
scripts/                  # Playwright e2e suites + utilities
docs/                     # RAPORT-FINAL.md (full development journal) + screenshots
tests/                    # node:test unit tests
```

## 🔒 Security & privacy

- Media proxies verify **per-URL HMAC signature + expiration**
- Rate limiting on mutating APIs, complete security headers (HSTS, `X-Frame-Options`, `Permissions-Policy`)
- User data stays **local**, on the device (profiles, history, preferences) — no first-party collection backend
- See [SECURITY.md](SECURITY.md) for responsible disclosure

## ⚖️ Disclaimer

CADRU STREAM is a **client for public metadata and subtitle APIs**. The project
does not host, store, or distribute any media files. Each instance operator is
responsible for their own use and for compliance with the law in their jurisdiction.

## ❤️ Support the project

If CADRU STREAM is useful to you, consider sponsoring — it helps with demo hosting,
new features, and source maintenance:

<div align="center">

**[💚 Sponsor on GitHub Sponsors](https://github.com/sponsors/alinionutjrs)**

</div>

## 🤝 Contributing

Contributions are welcome! Read [CONTRIBUTING.md](CONTRIBUTING.md) (🇷🇴) or the
[English version](CONTRIBUTING.en.md) for the local environment, ground rules,
and the PR checklist. For bugs, use the [issue templates](.github/ISSUE_TEMPLATE/).

## 📄 License

[MIT](LICENSE) © 2026 alinionutjrs
