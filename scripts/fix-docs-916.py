# -*- coding: utf-8 -*-
from pathlib import Path
p = Path('/home/user/cadru-stream/docs/RAPORT-FINAL.md')
s = p.read_text(encoding='utf-8')

old1 = "\u2705 LIVE (21 nov, dpl_7vyQRz357zPtsNpPJtS8KCj6rhZH \u2014 **design cinejoy.pk complet**); flows 0 erori JS + smoke 18/18 + 54/54 teste"
new1 = "\u2705 LIVE (21 nov, dpl_FtsV1Ke63FuBDTJp6VqJGgt45UWX \u2014 **design cinejoy.pk complet + fix build fonturi**); flows 0 erori JS + smoke 18/18 + 54/54 teste"
assert old1 in s, "old1"
s = s.replace(old1, new1, 1)

old2 = "- **Deployment PRODUC\u021aIE (actual):** `dpl_7vyQRz357zPtsNpPJtS8KCj6rhZH` (target production, creat 21 nov 2026, alias https://cadru-stream.vercel.app \u2014 **design cinejoy.pk complet: fundal fluid, pilul\u0103 glass, brand verde**)."
new2 = ("- **Deployment PRODUC\u021aIE (actual):** `dpl_FtsV1Ke63FuBDTJp6VqJGgt45UWX` (target production, 21 nov 2026, alias https://cadru-stream.vercel.app \u2014 **design cinejoy.pk complet**, commit `eaf1cf5`). "
        "NOT\u0102: deployment-urile prod `dpl_7vyQRz35\u2026`, `dpl_\u2026ocq4dt7ro`, `dpl_\u2026acmny1dow` au e\u0219uat la build \u2014 `next/font/google` (fetch de fonturi \u00een build) a picat pe worker-ele Vercel cu `BUILD_UTILS_SPAWN_1`; "
        "fix: fonturile Inter+Montserrat se \u00eencarc\u0103 la runtime prin `<link>` Google Fonts (identic cu cinejoy.pk), build-ul nu mai depinde de re\u021bea.")
assert old2 in s, "old2"
s = s.replace(old2, new2, 1)

old3 = "Validare: flows 13/13 + 0 erori JS, smoke meniuri 18/18, site/audit/tvos/webkit/vidora OK pe noul design, 54/54 teste \u2014 pe local, preview \u0219i produc\u021bie."
new3 = (old3 + " **Post-mortem deploy:** primele 3 `--prod` build-uri au e\u0219uat (`next/font/google` \u2192 `BUILD_UTILS_SPAWN_1`, 9\u201315 s), preview-ul trec\u00e2nd din cache; "
        "aliasul a r\u0103mas pe designul vechi p\u00e2n\u0103 la fix-ul `eaf1cf5` (fonturi la runtime prin `<link>`), dup\u0103 care prod = Ready 45 s, marcajele designului nou confirmate \u00een HTML-ul de produc\u021bie.")
assert old3 in s, "old3"
s = s.replace(old3, new3, 1)

old4 = "\u2192 `6e65b0f` (**design cinejoy.pk complet \u2014 reskin fullstack**) + docs `fc370ed`."
new4 = "\u2192 `6e65b0f` (**design cinejoy.pk complet \u2014 reskin fullstack**) \u2192 `eaf1cf5` (**fix build prod: fonturi la runtime**) + docs `fc370ed`."
assert old4 in s, "old4"
s = s.replace(old4, new4, 1)

p.write_text(s, encoding='utf-8')
print("docs corectate")
