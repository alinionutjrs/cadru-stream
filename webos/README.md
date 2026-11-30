# CADRU STREAM pe LG webOS TV 📺

Aplicația CADRU STREAM este **compatibilă nativ cu LG webOS** — când deschizi
adresa în browserul televizorului, interfața trece automat în Mod TV
(navigare cu telecomanda, focus mărit, taste webOS).

Acest folder transformă platforma într-o **aplicație instalabilă** pe TV
(apare în Launcher cu iconiță și splash screen), prin **LG Developer Mode**.

## Ce conține pachetul

| Fișier | Rol |
|---|---|
| `appinfo.json` | manifestul aplicației webOS (id `eu.cadru.stream`, tip web, 1920×1080) |
| `index.html` | redirect instant către Mod TV (`/tv` pe serverul de producție) |
| `icon.png` / `icon130.png` | iconițele din Launcher (80×80 / 130×130) |
| `bg.png` | splash screen 1280×720 |

## Instalare pe TV (Developer Mode)

1. **Activează Developer Mode pe TV:** instalează aplicația *Developer Mode*
   din LG Content Store, loghează-te cu contul de pe
   [webostv.developer.lge.com](https://webostv.developer.lge.com), activează
   Developer Mode și notează **IP-ul televizorului**.
   (Developer Mode se dezactivează automat la ~50 h — re-activează-l din aplicație.)
2. **Instalează CLI-ul webOS:** [ares-cli](https://webostv.developer.lge.com/develop/getting-started)
   (`npm i -g @webos-tools/cli`), apoi `ares-setup-device` cu IP-ul TV-ului
   (passphrase apare în aplicația Developer Mode).
3. **Pachetizează și instalează:**

   ```bash
   cd webos
   ares-package .                       # → eu.cadru.stream_2.0.0_all.ipk
   ares-install eu.cadru.stream_2.0.0_all.ipk
   ares-launch eu.cadru.stream
   ```

   Alternativ, fără CLI: **Dev Manager** (web UI pe portul 9991 al TV-ului) →
   *Install app* → încarcă fișierul `.ipk` generat mai sus.
4. Aplicația apare în **Launcher** cu iconița roșie CADRU — o pornești ca orice app.

## Ce primește TV-ul

Redirectul duce la **Mod TV** al platformei de producție, care are deja:

- navigare spațială completă (D-pad: sus/jos/stânga/dreapta/OK)
- tastele telecomenzii webOS: **Back (461)**, **Play/Pause (415)**, **Stop (413)**,
  **Rewind (412)**, **Fast-forward (417)** + variantele Tizen/Fire TV
- focus vizibil mărit pe carduri, tab-uri, butoane
- redirect automat `/` → `/tv` pe browsere TV (detecție user-agent webOS)

## Instanță proprie?

Dacă rulezi CADRU STREAM pe serverul tău, schimbă URL-ul din `index.html`
cu adresa instanței tale și rebuild-UI pachetul cu `ares-package .`.
