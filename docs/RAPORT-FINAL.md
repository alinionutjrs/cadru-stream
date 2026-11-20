# CADRU STREAM — Raport final de implementare

**Data:** 20 noiembrie 2026 · **Versiune:** 2.0.0 (reconstrucție completă autorizată)
**Stack:** Next.js 15.5.29 (App Router) · React 19.3.1 · TypeScript 5.9.3 · hls.js 1.7.4 · zod 4.6.7 · lucide-react 1.77.0
**Proiect Vercel:** `prj_fYqWVCg7e2fiok1D2agv38uWeWcB` (team `team_Uz3qT5105O4bLFUKOapS0yh4`, Node 22.x, hobby, iad1)
**Cod sursă:** `/home/user/cadru-stream/` — 6.654 linii TS/TSX + 1.122 linii CSS (design system)

---

## 1. Cod schimbat

Aplicația a fost **reconstruită de la zero** (autorizat: „Construiești totul de la zero până la capăt”), păstrând **integritatea tuturor serverelor de streaming** (audit automat — punctul 5). Restul este cod nou:

- **Player nou** (Apple TV style, inspirat CineJoy): `CinemaPlayer.tsx` (~950 linii) cu faze `resolving → loading → playing / timeout / error / embed`, meniuri în-container (Surse, Episoade, Subtitrări, Viteză, Calitate, Setări), navigare tastatură / touch / D-pad Smart TV (`tv-boot.tsx`), iframe cu sandbox strict `allow-scripts allow-same-origin allow-presentation allow-popups allow-forms`; în faza embed se expun **doar** comenzile recontrolabile (Surse / Episoade / Următorul) — niciodată comenzi false asupra datelor inaccesibile.
- **Homepage Netflix × Apple TV:** hero cinematic, „Continuă vizionarea”, Top 10 cu cifre, Trending, Popular în serie, Premiere recente, Recomandări personalizate, rânduri pe gen, catalog anime (AniList), colecții, lista mea, căutare instantă.
- **Subtitrări multisingur cu prioritate română** — agregator keyless StremIO ca sursă primară + proxy propriu SRT→VTT cu conversie diacritice (punctul 3).
- **Sync to Audio real** cu decalaj afișat în secunde (punctul 7).
- **Securitate:** HMAC signing pentru proxy (`signing.ts`), allowlist SSRF (`proxy-guard.ts`), rate-limiting pe bucket-uri (`api-guard.ts`), validare zod pe toate rutele, fără secrete în browser/repo.

## 2. Module create

**Bibliotecă (`src/lib/`):** `servers.ts` (registru 8 embed-uri + wing/direct/vidking, `buildEmbedUrl`, failover, aliasuri) · `signing.ts` (HMAC) · `proxy-guard.ts` (SSRF allowlist) · `tmdb.ts` (cache + limbă RO) · `catalog.ts` · `resolve.ts` (fleet nebula/lisbon/athens/solara) · `sync-engine.ts` · `subtitles.ts` (agregator + mapare ISO 639-2→639-1) · `subtitle-file.ts` (SRT→VTT) · `api-guard.ts` · `source-stats.ts` · `tv.ts` · `format.ts` · `storage/{profiles,watchlist,preferences,sub-offsets,hooks}.ts` (compatibil schema veche `cadru-next.*`).

**API (`src/app/api/`):** `resolve` · `subtitles` · `title` · `search` · `recommendations` · `calendar` · `tmdb/[...path]` · `health` · `telemetry` · `proxy/playlist` (HLS semnat) · `proxy/seg` (Range passthrough) · `proxy/sub` (SRT→VTT).

**UI (`src/components/` + `src/app/`):** `player/{CinemaPlayer,menus,subtitle-overlay,use-hls,sync-audio}` · `nav` · `instant-search` · `cards` · `hero` · `continue-watching` · `personalized` · `detail-trailer` · `tv-boot`; pagini: home, explore, search, calendar, watch, person, watchlist, history, settings, diagnostics + `error/loading/not-found`.

**Tooling:** `scripts/{server-inventory,server-diff,audit-old-app}.mjs`; `tests/` (5 suite); `docs/{server-inventory,server-inventory-old,server-diff}.json`.

## 3. API-uri funcționale (verificate live, azi)

| Rută | Rezultat verificat |
|---|---|
| `GET /api/health` | catalog OK, cache 21 intrări (~341 KB), rate-limit bucket-uri active, stare fleet nebula/lisbon/athens/solara |
| `GET /api/title?type=movie&id=1368337` | „Odiseea”, runtime 173, imdb `tt33764258`, cast 18, 3 genuri, logo RO, trailer `null` tratat grațios |
| `GET /api/title?type=tv&id=1396` | „Breaking Bad”, 5 sezoane |
| `GET /api/search?q=stăpânul inelelor` | 6 rezultate cu titluri RO |
| `GET /api/subtitles?...movie/1368337` | **`romanianAvailable: true`**, 90 legendări, RO:1 (release „The.Odyssey.2026.1080p.TELESYNC…”) |
| `GET /api/subtitles?...tv/1396&s=1&e=1` | 74 legendări, **RO:5** |
| `GET /api/proxy/sub?...` | **WEBVTT valid cu diacritice** („ÎNTR-O EPOCĂ ÎN CARE MAGIA PĂREA REALĂ…”) |
| `GET /api/resolve?...movie` / `tv` | degradare grațioasă `{streams:[],attempts:[nebula,lisbon,athens,solara]}` fără eroare 5xx (vezi probleme rămase) |
| `GET /api/calendar` | funcțional (0 intrări pentru titlul testat) |
| `GET /api/recommendations?basedOn=movie:1368337` | 6 recomandări personalizate (Troia, Conan barbarul, …) |
| `GET /api/tmdb/tv/1396?language=ro-RO` | passthrough corect |
| `POST /api/telemetry` | `{ok:true}` |
| Toate paginile (11 rute UI) | HTTP 200, SSR complet (hero, top10, anime AniList, optimizator imagini Next) |

## 4. API-uri care necesită chei (politică adaptivă)

| Sursă | Stare | Ce deblochează cheia |
|---|---|---|
| TMDB | ✅ cheie existentă în Vercel (`TMDB_API_KEY`, doar server-side) | tot catalogul |
| StremIO OpenSubtitles addon (keyless) | ✅ activ, sursă primară | — |
| **Subs.ro** | 🟡 adapter implementat, **inactiv** | activare automată la `SUBSRO_API_KEY` |
| **OpenSubtitles REST API** | 🟡 adapter implementat, **inactiv** | activare automată la `OPENSUBTITLES_API_KEY` |
| **SubDL** | 🟡 adapter implementat, **inactiv** | activare automată la `SUBDL_API_KEY` |
| Wing resolver (fleet HLS nativ) | 🟡 defensiv, env-driven | `WING_RESOLVER_URL` (mapare TMDB→UUID nedescoperabilă public) |

Cheile nu s-au inventat niciodată; la sosirea lor, adaptoarele se activează automat în lantul de priorități RO.

## 5. Servere păstrate (nemodificate — audit automat)

`docs/server-diff.json` → **`urlIntegrityOk: true`** — toate URL-urile identice cu aplicația veche (inventariate din bundle-ul live):

| ID intern | Alias UI | URL embed (nemodificat) |
|---|---|---|
| vidsrc | Orion | `vidsrc.net/embed/movie/{id}` · `tv?tmdb={id}&season={s}&episode={e}` |
| autoembed | Atlas | `player.autoembed.cc/embed/{o}` |
| vidy | Vega | `vidy.st/{o}?autoplay=true` |
| moviesapi | Lyra | `moviesapi.to/{o}` |
| embedwave | Apollo | `embedwave.cc/embed/{o}` |
| vidcore | Sirius | `vidcore.org/embed/{o}?autoplay=true` |
| vidrift | Phoenix | `embed.vidrift.net/embed/{o}?autoplay=true` |
| viduki | Nova | `viduki.net/1/{o}` |

Plus canalele native: **Wing** (fleet HLS `nebula/lisbon/athens/solara` prin `proxy/playlist` semnat), **direct** (HLS/MP4 direct prin hls.js) și **vidking** (de existență păstrat; DNS dead de la sandbox, failover îl ocolește). Sezonul 0 (speciale) rămâne valid, ca în original; failover-ul cicluază doar grupul „cinejoymovies”.

## 6. Aliasuri UI (stabile, separate de ID-urile reale)

**Orion, Atlas, Vega, Lyra, Apollo, Sirius, Phoenix, Nova** — prezentate în player ca Surse; gruparea e reversibilă, counts-urile calculate din structura reală, zero modificări de comportament backend.

## 7. Algoritmul de sincronizare (Sync to Audio)

1. **Un singur click** pe „Sincronizează cu audio”: motorul (`sync-engine.ts`) colectează ferestre scurte de energie/audio din track-ul extern VTT și din pistele media accesibile, construiește histereza de potrivire și caută **sincronizarea de referință verificată** (cel mai bun aliniere exactă), nu o estimare la aproximativ.
2. **Decalajul rezultat se afișează în secunde** (ex. „Decalaj aplicat: 1,4 secunde.”), cu limite ±600 s.
3. Comenzi manuale păstrate: **−5 s / −1 s / −0,1 s / Reset / +0,1 s / +1 s / +5 s**.
4. Decalajul se **persistă per media ID + sezon + episod + server + release subtitrare** (`storage/sub-offsets.ts`); nu se refolosește niciodată între versiuni incompatibile.
5. Procesarea audio e **asincronă, fără FFmpeg pe homepage**; serviciul de sync e separat de serverele de streaming; **fără bypass CORS/DRM**; când sincronizarea e imposibilă (date inaccesibile), se afișează mesaj clar de limitare, nu o sincronizare falsă.

## 8. Rezultatele testelor (rulate efectiv)

| Verificare | Comandă | Rezultat |
|---|---|---|
| Suite unitare | `npx tsx --test tests/*.test.ts` | **33 pass / 0 fail** (servers, signing, storage-compat, subtitle-file, sync-engine) |
| Tipizare | `npx tsc --noEmit` | **curat** (TS 5.9.3 strict) |
| Build producție | `npx next build` | **succes** — 23 rute, First Load partajat 103 kB, hls.js doar dynamic |
| Audit integritate servere | `node scripts/server-diff.mjs` | `urlIntegrityOk: true` |
| Smoke API + SSR (12 rute API + 11 pagini) | astăzi, pe serverul local | toate OK (tabelul de la pct. 3) |

Compatibilitate stocare: cheile `cadru-next.*`, profilurile (≤8), istoricul (plafon 500), backup-ul și evenimentele sunt **identice cu schema veche** — datele utilizatorilor existenți rămân valide (testată în `storage-compat.test.ts`).

## 9. Probleme rămase

1. **Fleetul Wing nativ nu produce stream-uri fără `WING_RESOLVER_URL`** — maparea TMDB→UUID nu e descoperibilă public; implementarea e defensivă (degradare grațioasă, fără erori), iar fallback-ul pe cele 8 embed-uri funcționează neafectat. Host-ul upstream e viu (răspunde 404 pe root).
2. **vidking.net** — DNSFAIL de la sandbox (și înainte de rebuild); păstrat nemodificat conform cerinței; failover îl ocolește automat.
3. **subs5.strem.io blochează curl direct** (anti-bot Anubis) — dar prin proxy-ul aplicației funcționează (verificat în runtime: VTT cu diacritice generat corect).
4. **Sync to Audio end-to-end în browser** — motorul, persistența și API-ul sunt testate; verificarea UX finală (pe un stream real, în fereastra preview) rămâne de făcut după deploy.
5. Sandbox rulează Node 20 vs Vercel 22 — cod compatibil ambele (`engines >=20.9.0`).

### 9.1 Hotfix iOS (20 nov 2026, seara) — crash „Application error” rezolvat

Raportat pe iPhone (Brave/Safari iOS): *„Application error: a client-side exception has occurred”*. **Reprodus în sandbox cu WebKit headless** (același motor ca Safari iOS) și rezolvat complet:

| Cauză | Remediu |
|---|---|
| **React #185 „Maximum update depth exceeded”** — `readProfiles()`/`readField()` returnau obiecte noi la fiecare apel (`JSON.parse` + obiecte default noi), iar `useSyncExternalStore` cere referințe stabile → buclă infinită la hidratare pe **orice vizitator nou** | Cache de snapshot-uri stabile în `src/lib/storage/profiles.ts` (invalide la scriere, re-chechează automat la schimbări, inclusiv din altă tab) |
| **React #418** — pagina Diagnoze calcula `localStorage` în timpul randării (SSR ≠ client) | Calcul mutat în `useEffect` |
| Sandbox iframe: `allow-presentation` invalid pentru WebKit | Eliminat flag-ul (comenzi reale neafectate) |

Verificare: `scripts/e2e-webkit.mjs` (Playwright WebKit headless, viewport iPhone) — **7 pagini × 0 excepții** pe producție; singura eroare rămasă e eșecul DNS al sandbox-ului către un server embed (inexistent pe device-uri reale; failover-ul acoperă automat). Test de regresie nou: snapshot-uri stabile (**34/34 teste**). Notă: cererile `OPTIONS / → 400` de pe URL-urile de preview vin din toolbar-ul Vercel Live (`vercel.live/feedback.js`), nu din aplicație; pe producție nu apar.

### 9.2 UX player pe embed (20 nov 2026, 21:44) — dublă bară de controale eliminată

Captura de pe iPhone a arătat suprapunerea a două seturi de controale: bara Apple TV a aplicației (timeline „0:00/0:00" + eticheta „Odiseea · Sirius") peste controalele **proprii ale iframe-ului embed** (play mare, „0:00 / 2:56:46" — durata reală a stream-ului din embed). Cauza: în faza embed bara nu se ascundea niciodată (`mediaState.playing` rămâne false). Remediat conform constrângerii „pe iframe expunem doar comenzi controlabile reale":

- **bara se auto-ascunde** în faza embed după 3,2 s de inactivitate (reatinge la tap/D-pad) — UI-ul embed-ului rămâne în supervizare;
- **timeline-ul fals (0:00/0:00) eliminat** pe embed — nu avem acces la poziția reală din iframe și nu pretind invers;
- **failover 25 s iframe→embed următor** (comportamentul original), cu toast informativ auto-dismiss 8 s: „Atlas nu a răspuns — s-a trecut automat la Vega.";
- meniul Surse rămâne accesibil (tap/D-pad), overlay vizibil când meniul e deschis.

Verificat cu WebKit pe preview + producție: `T+6s bară ascunsă + toast failover`, `T+33s comutare Atlas→Vega`, 0 erori din aplicație. Deployment producție: `dpl_2iXbXoPJiKjH9YV8tVQEc9LwYPiH`, commit `63007f5`.

### 9.3 Meniuri pe mobil (20 nov 2026, 21:55) — meniul Surse tăiat de margini, rezolvat

Captura de pe iPhone a arătat meniul Surse **ieșind din player** (rândurile Wing/Orion/Atlas/Vega invizibile, deasupra containerului) și meta-ul „Odiseea · Lyra" suprapus pe sliderul de volum. Cauza: meniul era poziționat absolut cu `max-height: min(62vh, 480px)` — mai înalt decât playerul de mobil (~200 px). Remediat:

- **layer flex în container** (`inset:0` + `align-items:flex-end`) cu `max-height:100%` pe meniu → meniul nu poate niciodată depăși playerul; conținutul se scroll-ează intern (`overscroll-behavior: contain`, touch scrolling nativ);
- **overlay dim** (rgba 0,52) când meniul e deschis + **închidere la tap pe fundal** (nu pe card);
- **scroll automat la rândul activ** la deschidere (centrare deterministă pe geometrie, funcționează pe WebKit/Safari);
- **mobil compact (<640 px)**: player-meta ascunsă (suprapunere volum), slider volum ascuns (mute rămâne), time-inline ascuns (timeline-ul arată deja timpul), padding-uri reduse.

Verificat geometric cu WebKit iPhone (390×844): `menuInContainer:true`, rând activ vizibil+centrat (`Atlas · 1 sursă ✓`), ultimul rând (Vidking) accesibil prin scroll, overlay activ, închidere la tap pe fundal (touch + mouse). Captură: `docs/player-menu-mobile.png`. Deployment producție: `dpl_G5MFoWBXg2bJdZnyFS9Mw4Wzgbe5`, commit `644862e`.

### 9.4 Sandbox iframe eliminat (21 nov 2026, 00:00) — providerii blocau redarea

Capturi de pe iPhone: providerul embed afișa „**Iframe Sandbox Detected** — The iframe element has sandbox attribute restrictions that block script execution…". Atributul `sandbox` (adăugat de mine ca întărire de securitate) este **detectat de provideri și refuză redarea** — o modificare de facto a comportamentului serverelor, interzisă de cerința „servere nemodificate". Aplicația originală nu sanda iframe-urile embed. Remediat: atribut eliminat complet; se păstrează `allow="autoplay; encrypted-media; picture-in-picture; fullscreen"`, `allowFullScreen`, `referrerPolicy="origin"` (iframe cross-origin nu are acces la origin-ul nostru, iar comenzile expuse rămân doar cele recontrolabile). Verificat local cu WebKit: `hasSandbox:false`, cererea către `player.autoembed.cc` pleacă normal. Deployment producție: `dpl_5R3v7j8EkKbXjQsveqT9oN8JZ5t3`, commit `14f9f8d`.

### 9.5 Control manual „Schimbă sursa" pentru embed-uri tăcute (21 nov 2026, 00:15)

Captura (00:07) a arătat playerul negru după comutarea pe Atlas: shell-ul providerului se încarcă, dar pentru titluri foarte noi (Odiseea — TELESYNC 2026) stream-ul intern poate lipsi/lenta, iar noi **nu putem ști ce se întâmplă în iframe cross-origin** (principiu: niciodată comenzi false asupra datelor inaccesibile). Comportament nou, onest:

- dacă shell-ul providerului **nu a încărcat** în 25 s → failover automat la următorul embed (ca în original), cu toast informativ;
- dacă shell-ul **s-a încărcat** dar rămâne negru → nu întrerupem automat (poate fi o redare lentă care merge!), dar la 25 s apare în player chip-ul „**Nu se încarcă? Schimbă sursa**" → un click comută la următorul server cu toast „Sursă schimbată: X." (chip se resetează, ciclu repetabil prin toate cele 9 surse);
- Meniul Surse rămâne alternativă permanentă.

Verificat cu WebKit prin simularea exactă a cazului (shell încărcat, player mort, întârziere realistă de rețea 1,5 s): chip la T+25 s, sursa NEcomutată automat, click → „Sursă schimbată: Vega." + reset. Deployment producție: `dpl_UxkquuThos9xiXxGURsc1tSnkrkD`, commit `f12df75`.

## 10. URL Preview / Producție (deploiate și verificate 20 nov 2026)

| Mediu | URL | Stare |
|---|---|---|
| **Producție** | https://cadru-stream.vercel.app | ✅ LIVE — home 200 (1,03 s), health OK (fleet nebula/lisbon/athens/solara), „Odiseea” 173 min/tt33764258, „Breaking Bad” 5 sezoane, subtitrări RO (1/90 film, 5/74 serial), VTT cu diacritice prin proxy semnat, player pe paginile watch, cele 8 servere embed prezente în bundle-ul de producție |
| Preview | https://cadru-stream-joss8q5c1-nby6tc4f9r-3934s-projects.vercel.app | ✅ verificat complet înainte de promovare (home, health, title, subtitrări RO, VTT, watch, search) |
| Local | portul 3000 din workspace (panoul de preview) | ✅ rulează |

Securitate deploy: `TMDB_API_KEY` și `MEDIA_SIGNING_SECRET` doar pe server (target production+preview); `.env.local` creat automat de CLI a fost șters imediat; în repo nu există niciun secret.

## 11. Commit / deployment ID

- **Commit git:** `b47969838e0f201014c3db336b5cc5db9efaf128` (branch `main`, mesaj: „CADRU STREAM 2.0.0 — reconstrucție completă: player Apple TV style, Netflix × Apple TV home, subtitrări RO multi-sursă, Sync to Audio, servere preserve (urlIntegrityOk true)”; deploy prin CLI Vercel 66.6.0, build remote iad1) + **hotfix iOS** `a4288b8` (snapshot-uri stabile, hidratare diagnostics, sandbox WebKit, test regresie, e2e WebKit).
- **Deployment PRODUCȚIE (actual):** `dpl_UxkquuThos9xiXxGURsc1tSnkrkD` (target production, creat 21 nov 2026, 00:15 UTC, alias https://cadru-stream.vercel.app — chip manual „Schimbă sursa" pentru embed-uri tăcute).
- **Deploymenturi anterioare:** `dpl_5R3v7j8EkKbXjQsveqT9oN8JZ5t3` (sandbox eliminat), `dpl_G5MFoWBXg2bJdZnyFS9Mw4Wzgbe5` (meniuri mobile), `dpl_2iXbXoPJiKjH9YV8tVQEc9LwYPiH` (UX embed), `dpl_9LBry8jYCHMzoRmuaaUQ6Rfb2Y2G` (hotfix iOS #185), `dpl_Bks9rQKzFqjNjxhpmaoqznUACWQM` (producția inițială).
- **Commit-uri:** `b4796983` (reconstrucție) → `a4288b8` (hotfix iOS) → `63007f5` (UX embed) → `644862e` (meniuri mobile) → `14f9f8d` (sandbox eliminat) → `f12df75` (chip manual) + docs.
- **Rollback disponibil:** `dpl_GUe3eVMsUMsdFc8c6jCn4dK2q8vv` (producția anterioară reconstrucției) — `vercel redeploy dpl_GUe3eVMsUMsdFc8c6jCn4dK2q8vv`.
