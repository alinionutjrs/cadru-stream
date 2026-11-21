#!/usr/bin/env python3
"""Inserează §9.19 (audit fullstack + Mod TV) înainte de secțiunea 10 și actualizează secțiunile 10/11."""
p = "docs/RAPORT-FINAL.md"
s = open(p, encoding="utf-8").read()

sect = """### 9.19 Audit fullstack + audit Mod TV (21 nov 2026)

**Comit:** `0d25d1d` — „Audit fullstack + audit Mod TV: fix-uri și hardening”.

**Perimetru auditat:** 15 pagini, 13 rute API, librăriile TV (`tv.ts`, `tv-boot.tsx`, `tv-os.tsx`, `/tv`), headers, performanță, accesibilitate, securitate.

**Constatări și rezolvări:**

1. **Gap Mod TV (principal):** `/tv` nu avea acces la noul catalog VeziAici.NET → tab nou „Emisiuni RO” (TABS + `TvData.roShows` + branch `loadTab("ro")` + Shelf cu postere, 14 carduri pe prod; literă-mare fallback când emisiunea nu are poster `.tvos-ro-letter`).
2. **e2e-rotv fragil la drift de sursă:** episodul 39311 avea 3 oglinzi VK la probe, între timp sursa servește 1 server Vidmoly → testul citeste acum serverele din `/api/veziaici?mode=post` și aserțiunile se adaptează (switcher aserțuit doar la ≥2 servere; la 1 server UI-ul ascunde corect switcherul — comportament confirmat în `ro-tv/play/[id]`).
3. **e2e-webkit zgomot third-party:** 11 „erori” pe `/ro-tv/play/39311` erau din iframe-urile vidmoly/vkvideo (cross-origin, enumerateDevices, 403) în sandbox WebKit → filtrate după host/origine; rezultat: **13 pagini, TOTAL ERORI: 0**.
4. **Header `Permissions-Policy` lipsă** → adăugat în `next.config.ts`: `camera=(), microphone=(), geolocation=(), payment=(), usb=()` — confirmat live pe prod.
5. **Scripturi e2e cu localhost hardcodat** (`e2e-menus-smoke`, `dbg-tv-ro`) → acceptă `argv[2]`/`BASE`, rulează pe orice mediu.
6. **Probe a11y nouă** (`scripts/probe-a11y.mjs`): 0 butoane/link-uri fără nume accesibil pe 6 pagini cheie, `lang="ro"` peste tot, headings prezente. `alt=""` pe postere = pattern ARIA corect (imaginea e decorativă în contextul numelui accesibil al cardului — alt descriptiv ar dubla anunțul pentru screen reader).

**Verdict pe domenii (fără defecte rămase):**

- **Securitate:** headers baseline complete (HSTS preload 2y, nosniff, SAMEORIGIN, Referrer-Policy, Permissions-Policy); `X-Powered-By` absent; proxy-urile playlist/seg/sub verifică semnătura HMAC (`verifyProxyUrl`); `/api/telemetry` (singura mutație) rate-limitat 120/min/IP + payload validat (regex + limite); scan secrets pe chunk-uri client = curat; `MEDIA_SIGNING_SECRET` doar server.
- **API:** mode whitelist, coerciție numerică, `q` truncat la 80, fără SSRF (URL-uri construite din constante), erori sanitizate 120 caractere, cache `s-maxage=900` + SWR.
- **Performanță:** `/tv` 76 KB (ideal pt TV), `/ro-tv` 43 KB, chunk player+hls 576 KB lazy; observație (ne-blocantă): home = HTML SSR greu (~900 KB, payload RSC cu toate rafturile) — optimizare viitoare posibilă prin streaming Suspense, nu s-a atins (risc inutil).
- **Mod TV:** D-pad spațial funcțional, focus vizibil (outline 4–5px), 7 tab-uri navigabile, taste webOS (461 back, 415 play/pause), redirect webOS, e2e-tvos **16/16** pe preview + prod.

**Baterie e2e finală — local + preview (`dt5ue9mj8`) + prod:** rotv OK (adaptiv), settings-functional **17/17**, flows 0 erori, site OK (meniu 5 link-uri), menus-smoke **18/18**, tvos **16/16**, webkit **0 erori/13 pagini**, npm test **54/54**, repro #418 curat, health API OK.

**Deploys:** preview `cadru-stream-dt5ue9mj8-…` READY → prod **`dpl_6HsxtxXCiyzQjTi1Kigs1cE66uFw`** READY (commit `0d25d1d`), alias https://cadru-stream.vercel.app. Verificat pe prod: Permissions-Policy live, health OK, rotv OK, settings 17/17, tvos OK, `/tv?tab=ro` = 14 carduri VeziAici cu tab activ corect.

"""

marker = "## 10. URL Preview / Producție"
i = s.index(marker)
s = s[:i] + sect + s[i:]

# Secțiunea 10: rând producție actualizat + preview nou
old_row = "| **Producție** | https://cadru-stream.vercel.app | ✅ LIVE (21 nov, dpl_3YeQsfV8nSBY2pk29riWkp4qprLN — **toate setările funcționale**); settings-functional 17/17 + flows 0 erori + 54/54 teste |"
new_rows = "| **Producție** | https://cadru-stream.vercel.app | ✅ LIVE (21 nov, **dpl_6HsxtxXCiyzQjTi1Kigs1cE66uFw** — **audit fullstack + Mod TV, tab „Emisiuni RO”**); settings 17/17 + tvos 16/16 + rotv OK + Permissions-Policy live |\n| Preview (21 nov) | https://cadru-stream-dt5ue9mj8-nby6tc4f9r-3934s-projects.vercel.app | ✅ baterie completă înainte de promovare (rotv, settings 17/17, flows, site, menus 18/18, tvos 16/16, webkit 0) |"
assert s.count(old_row) == 1
s = s.replace(old_row, new_rows, 1)

old_prod_line = "- **Deployment PRODUCȚIE (actual):** `dpl_Dr1jMjry88CBnUrYkqojrR6Bc1CR` (21 nov — **sursă nouă VeziAici.NET: /ro-tv emisiuni și seriale românești**; commit `2fc64c5`)."
new_prod_line = "- **Deployment PRODUCȚIE (actual):** `dpl_6HsxtxXCiyzQjTi1Kigs1cE66uFw` (21 nov — **audit fullstack + Mod TV: tab „Emisiuni RO” în /tv, Permissions-Policy, e2e adaptive**; commit `0d25d1d`).\n- **Deployment anterior:** `dpl_Dr1jMjry88CBnUrYkqojrR6Bc1CR` (21 nov — **sursă nouă VeziAici.NET: /ro-tv emisiuni și seriale românești**; commit `2fc64c5`)."
assert s.count(old_prod_line) == 1
s = s.replace(old_prod_line, new_prod_line, 1)

old_commits = "`2fc64c5` (**VeziAici.NET — emisiuni RO**) + docs `fc370ed`."
new_commits = "`2fc64c5` (**VeziAici.NET — emisiuni RO**) → `21efb36` (docs §9.18) → `0d25d1d` (**audit fullstack + Mod TV**)."
assert s.count(old_commits) == 1
s = s.replace(old_commits, new_commits, 1)

old_prod_note = "Producție: `dpl_Dr1jMjry88CBnUrYkqojrR6Bc1CR` (Ready, 21 nov)."
new_prod_note = "Producție: `dpl_6HsxtxXCiyzQjTi1Kigs1cE66uFw` (Ready, 21 nov)."
assert s.count(old_prod_note) == 1
s = s.replace(old_prod_note, new_prod_note, 1)

open(p, "w", encoding="utf-8").write(s)
print("§9.19 inserat + secțiuni 10/11 actualizate")
