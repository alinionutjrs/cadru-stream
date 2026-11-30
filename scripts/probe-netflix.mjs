// Probe interfață Netflix + titluri mereu vizibile
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:3000';
const b = await chromium.launch();
const results = [];
const rep = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };

// 1) Vizitator nou (localStorage curat): tema Netflix + titluri vizibile pe carduri
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4500);
const themeAttr = await p.evaluate(() => document.documentElement.dataset.cjTheme || '(lipsă)');
const accent = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cj-accent').trim());
rep('Tema Netflix aplicată implicit (data-cj-theme)', themeAttr === 'netflix', themeAttr);
rep('Accent roșu Netflix (#E50914)', /#e50914/i.test(accent), accent);
const titles = await p.evaluate(() => [...document.querySelectorAll('.card-title')].filter((t) => t.offsetParent !== null && t.textContent.trim().length > 0).map((t) => t.textContent.trim()));
rep('Numele filmelor vizibile (≥8 carduri cu titlu)', titles.length >= 8, `${titles.length} titluri: ${titles.slice(0, 3).join(' | ')}`);
// hover zoom Netflix
const card = await p.$('.media-card .card-frame');
if (card) {
  await card.hover().catch(() => {});
  await p.waitForTimeout(450);
  const tr = await card.evaluate((el) => getComputedStyle(el).transform);
  rep('Hover card: zoom Netflix (transform)', tr && tr !== 'none', tr.slice(0, 40));
}
await p.screenshot({ path: 'refs/local/netflix-home.png', clip: { x: 0, y: 0, width: 1440, height: 900 } });

// 2) Regression: cu imageLogos=ON titlurile RĂMÂN vizibile (bug-ul original)
await ctx.addInitScript(() => localStorage.setItem('cadru-next.preferences', JSON.stringify({ imageLogos: true })));
const p2 = await ctx.newPage();
await p2.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await p2.waitForTimeout(4500);
const titles2 = await p2.evaluate(() => [...document.querySelectorAll('.card-title')].filter((t) => t.offsetParent !== null && t.textContent.trim().length > 0).length);
rep('imageLogos=ON: titlurile RĂMÂN vizibile (bug fix)', titles2 >= 8, `${titles2} titluri`);
await ctx.close();

// 3) Mobil 390px: fără overflow + titluri vizibile
const m = await b.newPage({ viewport: { width: 390, height: 844 } });
await m.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await m.waitForTimeout(4500);
const ov = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
const titlesM = await m.evaluate(() => [...document.querySelectorAll('.card-title')].filter((t) => t.offsetParent !== null).length);
rep('Mobil 390px: fără overflow orizontal', ov.sw <= ov.cw, `${ov.sw}/${ov.cw}`);
rep('Mobil: titluri vizibile', titlesM >= 6, `${titlesM}`);
await m.screenshot({ path: 'refs/local/netflix-mobile.png', clip: { x: 0, y: 0, width: 390, height: 844 } });
await b.close();
const okCount = results.filter(Boolean).length;
console.log(`\n${okCount}/${results.length} OK`);
process.exit(okCount === results.length ? 0 : 1);
