# -*- coding: utf-8 -*-
from pathlib import Path
p = Path('/home/user/cadru-stream/docs/RAPORT-FINAL.md')
s = p.read_text(encoding='utf-8')

sec = """### 9.18 Sursă nouă: VeziAici.NET — emisiuni și seriale românești (21 nov 2026)

Cerere: „Adauga sursele https://veziaici.net/ daca poti". Investigat site-ul: portal românesc WordPress (emisiuni TV RO + seriale), **API public wp-json deschis** (fără chei), player-e publice per episod (oglinzi VK Video + Vidmoly). Comitat `2fc64c5`:

| Componentă | Implementare |
|---|---|
| **`src/lib/veziaici.ts`** | Client pentru API-ul WordPress public: emisiuni (categorii → grupate pe secțiune), episoade paginat, detaliu post, căutare; cache Next 30 min, extragere thumb-uri din `content.rendered` (site-ul nu inlinează `_embed`/og:image) |
| **`/api/veziaici`** | Proxy `mode=shows|episodes|post|search`, CORS + `s-maxage=900` |
| **/ro-tv** | Grid emisiuni cu afișe reale + badge „N ep." (25 emisiuni, top după count) |
| **/ro-tv/[id]** | Lista episoadelor, ordonate de la cel mai nou, paginat (15/pagină) |
| **/ro-tv/play/[id]** | Player cu comutare **Server 1/2/3** între oglinzile VK Video/Vidmoly (iframe public) + fallback curat + link „deschide pe veziaici.net" |
| **Nav + Home** | Link „Emisiuni RO" în pilulă și portal; rail orizontal cu top-12 emisiuni pe homepage |

Validare: `e2e-rotv.mjs` — 7 aserțiuni OK (catalog 24 carduri, episoade, player VK încărcat, comutare Server 1↔2 schimbă iframe-ul, fallback fără player, 0 erori JS) pe local, preview și producție; regresie completă verde (flows 0 erori, smoke 18/18, settings-functional 17/17, 54/54 teste). Notă: doar metadate publice (wp-json) + player-e publice în iframe — CADRU nu găzduiește fișiere, identic cu restul surselor embed.

Producție: `dpl_Dr1jMjry88CBnUrYkqojrR6Bc1CR` (Ready, 21 nov).

"""
s = s.replace("## 10. URL Preview / Produc\u021bie (deploiate \u0219i verificate 20 nov 2026)", sec + "## 10. URL Preview / Produc\u021bie (deploiate \u0219i verificate 20 nov 2026)", 1)

old11 = "- **Deployment PRODUC\u021aIE (actual):** `dpl_3YeQsfV8nSBY2pk29riWkp4qprLN` (21 nov \u2014 **toate set\u0103rile func\u021bionale: teme globale, autoplay, prioritate RO, surs\u0103 preferat\u0103**; commit `d1dd2f7`)."
new11 = old11 + "\n- **Deployment PRODUC\u021aIE (actual):** `dpl_Dr1jMjry88CBnUrYkqojrR6Bc1CR` (21 nov \u2014 **surs\u0103 nou\u0103 VeziAici.NET: /ro-tv emisiuni \u0219i seriale rom\u00e2ne\u0219ti**; commit `2fc64c5`)."
assert old11 in s
s = s.replace(old11, new11, 1)

old12 = "\u2192 `d1dd2f7` (**toate set\u0103rile func\u021bionale**) + docs `fc370ed`."
new12 = "\u2192 `d1dd2f7` (**toate set\u0103rile func\u021bionale**) \u2192 `2fc64c5` (**VeziAici.NET — emisiuni RO**) + docs `fc370ed`."
assert old12 in s
s = s.replace(old12, new12, 1)

p.write_text(s, encoding='utf-8')
print("docs ok")
