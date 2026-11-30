# Ghid de contribuție

**🇷🇴 Română** · [🇬🇧 English](CONTRIBUTING.en.md)

Mulțumim că vrei să contribui la **CADRU STREAM**! 🎬

## Cum să începi

1. **Fork** + **branch** din `main`: `git checkout -b feature/numele-tau`
2. Păstrează commit-urile mici, cu mesaje descriptive (română sau engleză)
3. Deschide un PR folosind [template-ul](.github/PULL_REQUEST_TEMPLATE.md)

## Mediu local

```bash
npm ci          # dependențe exacte
npm run dev     # server dev pe :3000
npm test        # teste unitare (node:test)
npm run typecheck
npm run build
```

Variabile de mediu (`.env.local`, NU îl comite):

| Variabilă | Obligatorie | Descriere |
|---|---|---|
| `TMDB_API_KEY` | da | metadate catalog (themoviedb.org) |
| `MEDIA_SIGNING_SECRET` | recomandat | semnătura HMAC pentru proxy-uri; generare: `openssl rand -hex 32` |

## Reguli de aur

1. **Zero secrete în repo sau în codul de client.** Cheile trăiesc doar în env-urile server.
2. **Mobil fără overflow** — orice modificare vizuală se testează la 390px.
3. **Mod TV rămâne funcțional** — `/tv` cu navigare D-pad și focus vizibil (`data-tv-focus`).
4. **Subtitrările românești rămân prioritare** — orice atingere a playerului păstrează RO-first.
5. **Sursele de streaming se schimbă doar în `src/lib/servers.ts`** cu integritate verificată (`urlIntegrityOk: true`).
6. Testele e2e (`scripts/e2e-*.mjs`) rulează **secvențial** — Playwright paralel pe același mediu produce rezultate false.

## Stil

- TypeScript strict, fără `any` nou
- Componente client doar unde e nevoie de interactivitate
- CSS în `globals.css` + fișiere tematice (`netflix.css`, `settings-exit.css`), cu variabile `--cj-*`
- Interfața în română

## Vulnerabilități

NU deschide issue-uri publice pentru securitate — vezi [SECURITY.md](SECURITY.md).
