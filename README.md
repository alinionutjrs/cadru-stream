<div align="center">

**🇷🇴 Română** · [🇬🇧 English](README.en.md)

</div>

<div align="center">

# 🎬 CADRU STREAM

**Platformă premium de filme și seriale — interfață Netflix, subtitrări românești multi-sursă, Mod TV și profiluri multiple.**

[![CI](https://github.com/alinionutjrs/cadru-stream/actions/workflows/ci.yml/badge.svg)](https://github.com/alinionutjrs/cadru-stream/actions/workflows/ci.yml)
[![Licență](https://img.shields.io/badge/licen%C8%9B%C4%83-MIT-green.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-black)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.3-blue)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)](https://www.typescriptlang.org)
[![Deploy](https://img.shields.io/badge/deploy-Vercel-black)](https://vercel.com)

**Demo live → [cadru-stream.vercel.app](https://cadru-stream.vercel.app)**

![CADRU STREAM — interfața Netflix](docs/screenshots/home-netflix.png)

</div>

---

## ✨ Funcționalități

- 🎥 **Player cinematic** — stil Apple TV, controale glass, picture-in-picture, fullscreen, viteza de redare, sleep timer, skip intro
- 🇷🇴 **Subtitrări românești multi-sursă** — agregare din surse publice cu prioritate RO, sincronizare fină (offset + drift), stilizare completă (font, mărime, culoare, glow)
- 🖥️ **Mod TV** — navigare cu telecomanda (D-pad spațial), taste webOS (back 461, play/pause 415), focus vizibil mărit, interfață dedicată pe `/tv`
- 🇷🇴 **Emisiuni românești** — catalog live din [VeziAici.NET](https://veziaici.net) (Survivor, Asia Express, Las Fierbinți, Chefi la Cuțite și multe altele)
- ⚡ **Încărcare instant** — home cu streaming Suspense (shell instant, rândurile curg pe măsură ce sosesc) și skeletons pe toate rutele, fără layout shift
- 🌓 **Interfață Netflix implicită** — zoom la hover pe carduri, hero cinematic, nav solid — plus 11 teme CADRU și accent personalizat
- 👤 **Profiluri multiple** — istoric, progres, listă personală și setări separate per profil, cu backup/export JSON
- 🔀 **Servere multiple cu failover** — Wing nativ (HKDF lumen-gate), Vidora, VidSrc, AutoEmbed și altele, cu comutare instant
- 🎧 **Sync to Audio** — sincronizarea subtitrărilor pe pista audio cu un click
- 📱 **Mobile-first** — fără overflow, sertar bottom-sheet, drawer-uri portal
- ⚙️ **Setări reale** — fiecare opțiune din setări are efect imediat și vizibil (19 verificări e2e automate)

## 🖼️ Interfață

| Desktop (tema Netflix) | Mobil | Mod TV |
|---|---|---|
| ![Desktop](docs/screenshots/home-netflix.png) | ![Mobil](docs/screenshots/mobil-netflix.png) | ![Mod TV](docs/screenshots/mod-tv.png) |

## 🧰 Tehnologii

| Strat | Ales |
|---|---|
| Framework | [Next.js 15.5](https://nextjs.org) (App Router, React Server Components) |
| UI | [React 19.3](https://react.dev), CSS pur cu tokens `--cj-*` (zero dependențe CSS) |
| Limbă | TypeScript 5.9 (strict) |
| Video | [hls.js 1.7.4](https://github.com/video-dev/hls.js/) + embed-uri iframe cu failover |
| Date | TMDB (metadate), AniList (anime), VeziAici.NET (emisiuni RO), agregatoare publice de subtitrări |
| Testare | `node:test` (unit) + [Playwright](https://playwright.dev) (e2e: 9 suite, ~90 verificări) |
| Deploy | [Vercel](https://vercel.com) |

## 🚀 Cum rulezi local

```bash
git clone https://github.com/alinionutjrs/cadru-stream.git
cd cadru-stream
npm ci
cp .env.example .env.local   # completează cheile (vezi tabelul de mai jos)
npm run dev                  # http://localhost:3000
```

### Variabile de mediu

| Variabilă | Obligatorie | Descriere |
|---|---|---|
| `TMDB_API_KEY` | ✅ da | Cheia API de la [themoviedb.org](https://www.themoviedb.org/settings/api) (metadate catalog) |
| `MEDIA_SIGNING_SECRET` | recomandat | Secret HMAC pentru semnătura proxy-urilor media — generare: `openssl rand -hex 32` |

> 🔒 Cheile trăiesc **doar server-side**. Nu există secrete în repo, în codul de client sau în bundle-uri.

## ☁️ Deploy pe Vercel

[![Deploy cu Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Falinionutjrs%2Fcadru-stream&env=TMDB_API_KEY%2CMEDIA_SIGNING_SECRET&project-name=cadru-stream)

Sau cu CLI: `npm i -g vercel && vercel`.

## 📺 LG webOS TV

Compatibilitate nativă: deschis în browserul televizorului, site-ul trece automat în **Mod TV**
(navigare telecomandă, focus mărit, taste webOS Back/Play/Pause/Stop/Rewind/FF).

Mod TV folosește **tema Netflin** (reimplementare CSS după [ahza-code/Netflin](https://github.com/ahza-code/Netflin)):
negru `#101010`, roșu doar unde contează, tab-uri uppercase, skeleton pulse pe postere, focus mare cu zoom.

Dorești iconiță în Launcher? Pachetul din [`webos/`](webos/README.md) se instalează pe LG
Developer Mode (`ares-package webos && ares-install …`) — apare ca aplicație cu splash screen.

## 🧪 Testare

```bash
npm test                       # teste unitare (node:test + tsx)
npm run typecheck              # tsc --noEmit
node scripts/e2e-flows.mjs     # fluxuri complete (Playwright)
node scripts/e2e-tvos.mjs      # Mod TV — 16 verificări webOS
node scripts/e2e-settings-functional.mjs   # fiecare setare are efect real — 19 verificări
node scripts/e2e-rotv.mjs      # catalog VeziAici.NET + player multi-server
```

> Suitele e2e rulează **secvențial** — Playwright paralel pe același mediu produce rezultate false.

## 📁 Structura proiectului

```
src/
├── app/                  # rute App Router (home, /watch, /tv, /ro-tv, /shorts, /settings…)
│   ├── api/              # proxy-uri semnate HMAC + API-uri (tmdb, subtitles, veziaici…)
│   └── tv/               # Mod TV (navigare telecomandă)
├── components/           # UI: player, hero, carduri, sertare, nav
│   └── player/           # CinemaPlayer — servere, subtitrări, sync, sleep, party
├── lib/                  # logică: surse, semnare, subtitrări, sincronizare, preferințe
│   └── storage/          # profiluri, watchlist, istoric, preferințe
└── …
scripts/                  # suite e2e Playwright + utilitare
docs/                     # RAPORT-FINAL.md (jurnal complet al dezvoltării) + screenshots
tests/                    # teste unitare node:test
```

## 🔒 Securitate & confidențialitate

- Proxy-urile media verifică **semnătură HMAC + expirare** per URL
- Rate limiting pe API-urile mutaționale, headers de securitate complete (HSTS, `X-Frame-Options`, `Permissions-Policy`)
- Datele utilizatorului rămân **local**, pe dispozitiv (profiluri, istoric, preferințe) — nu există backend propriu de colectare
- Vezi [SECURITY.md](SECURITY.md) pentru raportarea responsabilă

## ⚖️ Disclaimer

CADRU STREAM este un **client pentru API-uri publice de metadate și subtitrări**. Proiectul
nu găzduiește, nu stochează și nu distribuie fișiere media. Fiecare operator de instanță
este responsabil de utilizarea sa și de conformitatea cu legislația din jurisdicția sa.

## ❤️ Susține proiectul

Dacă CADRU STREAM îți este util, consideră o sponsorizare — ajută la găzduirea demo-ului,
la dezvoltarea funcțiilor noi și la mentenanța surselor:

<div align="center">

**[💚 Sponsorizează pe GitHub Sponsors](https://github.com/sponsors/alinionutjrs)**

</div>

## 🤝 Contribuții

Contribuțiile sunt binevenite! Citește [CONTRIBUTING.md](CONTRIBUTING.md) (sau [versiunea în engleză](CONTRIBUTING.en.md)) pentru mediu local,
reguli și checklist-ul PR-ului. Pentru bug-uri folosește [template-urile de issue](.github/ISSUE_TEMPLATE/).

## 📄 Licență

[MIT](LICENSE) © 2026 alinionutjrs
