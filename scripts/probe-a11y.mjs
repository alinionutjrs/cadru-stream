// Probe a11y rapid: imagini fără alt, butoane/link-uri fără nume accesibil, headings
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:3000";
const PAGES = ["/", "/tv", "/ro-tv", "/ro-tv/play/39311", "/settings", "/explore"];
const b = await chromium.launch();
const pg = await b.newPage();
let total = 0;
for (const P of PAGES) {
  await pg.goto(BASE + P, { waitUntil: "domcontentloaded" }).catch(() => {});
  await pg.waitForTimeout(3500);
  const r = await pg.evaluate(() => {
    const imgs = [...document.querySelectorAll("img")];
    const noAlt = imgs.filter((i) => !i.getAttribute("alt")?.trim()).length;
    const btns = [...document.querySelectorAll("button, a")];
    const unnamed = btns.filter((el) => {
      const t = (el.textContent || "").trim();
      return !t && !el.getAttribute("aria-label") && !el.getAttribute("title") && !el.querySelector("img[alt], svg[aria-label], [aria-label]");
    }).length;
    const h = [...document.querySelectorAll("h1, h2")].length;
    const lang = document.documentElement.lang || "(lipsă)";
    return { noAlt, imgs: imgs.length, unnamed, btns: btns.length, h, lang };
  });
  const bad = r.noAlt + r.unnamed;
  total += bad;
  console.log(`${P.padEnd(22)} img:${String(r.imgs).padStart(3)} fărăAlt:${String(r.noAlt).padStart(2)} butoane:${String(r.btns).padStart(3)} fărăNume:${String(r.unnamed).padStart(2)} h1/h2:${r.h} lang:${r.lang}`);
}
await b.close();
console.log(total === 0 ? "A11Y PROBE: OK" : `A11Y PROBE: ${total} probleme`);
