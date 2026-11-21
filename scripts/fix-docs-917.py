# -*- coding: utf-8 -*-
from pathlib import Path
p = Path('/home/user/cadru-stream/docs/RAPORT-FINAL.md')
s = p.read_text(encoding='utf-8')

sec = """### 9.17 Toate func\u021bionalit\u0103\u021bile din Setari au efect real (21 nov 2026)

Cerere: \u201ecreeaza toate func\u021bionalit\u0103\u021bile din setari daca nu merg\u201d. Audit complet al fiec\u0103rui control din sertarul Setari + pagina /settings + panourile playerului: 4 set\u0103ri erau decorative (salvate, dar without efect) + temele nu atingea layer-ul cinejoy. Comitat `d1dd2f7`:

| Setare | \u00cenainte | Acum |
|---|---|---|
| **Teme (11) + Accent personalizat** | schimbau doar variabilele vechi; layer-ul cinejoy r\u0103m\u00e3nea verde fix | `applyTheme` seteaz\u0103 \u0219i `--cj-bg`/`--cj-accent`; blob-urile fluide, cardurile, switch-urile se recoloreaz\u0103 prin `color-mix`; default = verde cinejoy `#95FF50`; AMOLED \u2192 negru real, Turcoaz \u2192 accent `#71ddd0` (verificat e2e) |
| **Autoplay la reluarea vizion\u0103rii** (previewAutoplay) | decor | porne\u0219te redarea la canplay (master site-level, \u00een plus fa\u021b\u0103 de autoplay-ul playerului) |
| **Prioritate subtitr\u0103ri rom\u00e2ne\u0219ti** (autoRoSubtitles) | decor | OFF: nu mai for\u021beaz\u0103 RO (alege EN/prima); ON: upgrade RO ca \u00eenainte |
| **Sursa preferat\u0103** (preferredServer) | decor | citire SINCRON din localStorage la primul efect (starea hidratat\u0103 nu era gata la mount \u2014 de aceea nu func\u021biona); playerul porne\u0219te direct pe embed-ul ales (verificat: vidsrc \u2192 iframe direct, f\u0103r\u0103 pas nativ) |

Test nou `scripts/e2e-settings-functional.mjs` \u2014 **17/17**: comut\u0103 real fiecare setare \u0219i m\u0103soar\u0103 efectul observabil (fundal AMOLED #000, accent #ff8800 \u2192 variabil\u0103 global\u0103, reduce-motion \u2192 tranzi\u021bii 0 s, logouri on/off \u2192 titluri ascunse/vizibile, detail Pagin\u0103/Fereastr\u0103 \u2192 navigare/modal, chip 30 s \u2192 butoanele de salt actualizate, PiP ascuns din bar\u0103, subtitr\u0103ri 200% salvate per-profil). Bateria complet\u0103 verde: flows 0 erori, smoke 18/18, vidora OK, audit/tvos/webkit/site OK, 54/54 teste \u2014 local, preview \u0219i produc\u021bie. e2e-site actualizat la bottom-sheet (bottom=844 px).

Produc\u021bie: `dpl_3YeQsfV8nSBY2pk29riWkp4qprLN` (Ready, 21 nov).

"""
s = s.replace("## 10. URL Preview / Produc\u021bie (deploiate \u0219i verificate 20 nov 2026)", sec + "## 10. URL Preview / Produc\u021bie (deploiate \u0219i verificate 20 nov 2026)", 1)

old10 = "\u2705 LIVE (21 nov, dpl_FtsV1Ke63FuBDTJp6VqJGgt45UWX \u2014 **design cinejoy.pk complet + fix build fonturi**); flows 0 erori JS + smoke 18/18 + 54/54 teste"
new10 = "\u2705 LIVE (21 nov, dpl_3YeQsfV8nSBY2pk29riWkp4qprLN \u2014 **toate set\u0103rile func\u021bionale**); settings-functional 17/17 + flows 0 erori + 54/54 teste"
assert old10 in s, "old10"
s = s.replace(old10, new10, 1)

old11 = "- **Deployment PRODUC\u021aIE (actual):** `dpl_FtsV1Ke63FuBDTJp6VqJGgt45UWX` (target production, 21 nov 2026, alias https://cadru-stream.vercel.app \u2014 **design cinejoy.pk complet**, commit `eaf1cf5`)."
new11 = old11 + "\n- **Deployment PRODUC\u021aIE (actual):** `dpl_3YeQsfV8nSBY2pk29riWkp4qprLN` (21 nov \u2014 **toate set\u0103rile func\u021bionale: teme globale, autoplay, prioritate RO, surs\u0103 preferat\u0103**; commit `d1dd2f7`)."
assert old11 in s, "old11"
s = s.replace(old11, new11, 1)

old12 = "\u2192 `eaf1cf5` (**fix build prod: fonturi la runtime**) + docs `fc370ed`."
new12 = "\u2192 `eaf1cf5` (**fix build prod: fonturi la runtime**) \u2192 `d1dd2f7` (**toate set\u0103rile func\u021bionale**) + docs `fc370ed`."
assert old12 in s, "old12"
s = s.replace(old12, new12, 1)

p.write_text(s, encoding='utf-8')
print("docs ok")
