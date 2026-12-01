#!/usr/bin/env node
/**
 * PROBE TV PERFORMANCE (§9.30) — de ce: pe TV (webOS/Tizen, Chromium 56–68) blur/glass
 * (backdrop-filter) + tranziții = randare catastrofală. Verifică:
 *  1. Desktop (fără tv-mode): glass-ul rămâne activ (backdrop-filter prezent)
 *  2. tv-mode: 0 elemente cu backdrop-filter pe ecran
 *  3. tv-mode: tranziții instant (transition-duration 0s)
 *  4. tv-mode: variabilele glass → opac (lizibil fără blur)
 *  5. tv-mode: spinner păstrat animat (excepție)
 *  6. tv-mode: .row are content-visibility auto (randare întârziată)
 *  7. tv-mode: focus D-pad vizibil (outline 3px la focus din tastatură)
 *  8. tv-mode: blur spoilere funcțional păstrat (excepție)
 *  9. AUTO: UA de TV (Tizen) → html.tv-mode + tv-detectat automat la încărcare
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:3000';
let ok = 0, total = 0;
const rep = (name, cond, extra = '') => { total++; if (cond) ok++; console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };

const b = await chromium.launch();

// 1) Desktop normal: glass activ
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(2500);
const desktopBf = await p.evaluate(() => {
  const els = [...document.querySelectorAll('header, .nav, nav, *')].slice(0, 400);
  return els.filter((e) => e instanceof HTMLElement && getComputedStyle(e).backdropFilter && getComputedStyle(e).backdropFilter !== 'none').length;
});
rep('desktop fără tv-mode: glass activ (backdrop-filter)', desktopBf > 0, `${desktopBf} elemente cu blur`);

// 2-8) tv-mode activat manual
await p.evaluate(() => document.documentElement.classList.add('tv-mode'));
await p.waitForTimeout(600);
const tvBf = await p.evaluate(() => {
  const els = [...document.querySelectorAll('*')].slice(0, 600);
  return els.filter((e) => e instanceof HTMLElement && getComputedStyle(e).backdropFilter && getComputedStyle(e).backdropFilter !== 'none').length;
});
rep('tv-mode: 0 elemente cu backdrop-filter', tvBf === 0, `${tvBf} rămas(e)`);
const td = await p.evaluate(() => getComputedStyle(document.querySelector('.nav-chip, header a, button')).transitionDuration);
rep('tv-mode: tranziții instant (0s)', td === '0s', td);
const glass = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cj-glass').trim());
rep('tv-mode: --cj-glass devine opac', !glass.startsWith('rgba'), glass);
const spin = await p.evaluate(() => {
  const s = document.createElement('span');
  s.className = 'spin';
  document.body.appendChild(s);
  const d = getComputedStyle(s).animationDuration;
  s.remove();
  return d;
});
rep('tv-mode: spinner păstrat animat (1s)', spin === '1s', spin);
const cv = await p.evaluate(() => getComputedStyle(document.querySelector('.row')).contentVisibility);
rep('tv-mode: .row content-visibility auto', cv === 'auto', cv);
let outline = 'none/0px';
for (let i = 0; i < 12; i++) {
  await p.keyboard.press('Tab');
  await p.waitForTimeout(150);
  const st = await p.evaluate(() => ({
    tvf: document.activeElement?.hasAttribute('data-tv-focus'),
    o: getComputedStyle(document.activeElement).outlineStyle + '/' + getComputedStyle(document.activeElement).outlineWidth,
  }));
  if (st.tvf) { outline = st.o; break; }
}
rep('tv-mode: focus D-pad vizibil pe [data-tv-focus]', !outline.startsWith('none') && outline.includes('3px'), outline);
const spoiler = await p.evaluate(() => {
  const d = document.createElement('div');
  d.className = 'spoiler-hidden';
  document.body.appendChild(d);
  const f = getComputedStyle(d).filter;
  d.remove();
  return f;
});
rep('tv-mode: blur spoilere păstrat (funcțional)', spoiler.includes('blur'), spoiler);
await p.evaluate(() => document.documentElement.classList.remove('tv-mode'));

// 9) AUTO-detectare: UA Tizen → tv-mode pe <html>
const tv = await b.newPage({ viewport: { width: 1920, height: 1080 }, userAgent: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0; SmartTV) AppleWebKit/537.36' });
await tv.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await tv.waitForTimeout(2000);
const auto = await tv.evaluate(() => ({
  tv: document.documentElement.classList.contains('tv-mode'),
  det: document.documentElement.classList.contains('tv-detected'),
}));
rep('AUTO: UA Tizen → tv-mode + tv-detected', auto.tv && auto.det, JSON.stringify(auto));

await b.close();
console.log(`\nTV-PERF-PROBE: ${ok}/${total} OK`);
process.exit(ok === total ? 0 : 1);
