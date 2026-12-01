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

// 10) webOS pointer-sweep: hover pe card → ZERO prefetch-uri RSC (spy pe window.fetch)
const hero = await tv.evaluate(() => {
  const e = document.createElement('span');
  e.className = 'hero-logo';
  document.body.appendChild(e);
  const f = getComputedStyle(e).filter;
  e.remove();
  return f;
});
rep('tv-mode: hero-logo fără drop-shadow', hero === 'none', hero);
await tv.evaluate(() => {
  window.__rsc = 0;
  const orig = window.fetch.bind(window);
  window.fetch = (...args) => {
    try {
      const h = (args[1] || {}).headers;
      if (h && (h instanceof Headers ? h.has('RSC') : typeof h === 'object' && 'RSC' in h)) window.__rsc++;
    } catch {}
    return orig(...args);
  };
});
// (spy pe p = context desktop cu tv-mode activat manual; /filme e 404 sub UA TV — design TV funnelez pe /tv)
await p.evaluate(() => {
  window.__urls = [];
  window.__total = 0;
  const orig = window.fetch.bind(window);
  window.fetch = (...args) => {
    try {
      window.__total++;
      const inp = args[0];
      const url = typeof inp === 'string' ? inp : inp?.url || inp?.href || String(inp);
      const h = (args[1] || {}).headers;
      const isRsc = h ? (h instanceof Headers ? h.has('rsc') : !!(h.rsc || h.RSC)) : false;
      window.__urls.push(isRsc ? `RSC ${url}` : url);
    } catch {}
    return orig(...args);
  };
  document.documentElement.classList.add('tv-mode');
});
await p.mouse.move(10, 500);
// hover pe 6 carduri (dwell 120ms fiecare): guard broken ar da ~6 prefetch-uri; hero-ul poate aduce 1 RSC de fundal (rotație slide)
const cardsAll = await p.$$('.media-card');
for (const c of cardsAll.slice(0, 6)) {
  await c.hover();
  await p.waitForTimeout(350);
}
await p.waitForTimeout(400);
const tvUrls = await p.evaluate(() => window.__urls.slice());
const hasWatchTv = tvUrls.filter((u) => u.startsWith('RSC'));
rep('TV pointer sweep: max 1 RSC de fundal la 6 hover-uri (guard activ)', hasWatchTv.length <= 1, `${hasWatchTv.length} RSC din 6 hover-uri`);

// control negativ: fără tv-mode, prefetch la hover merge (guard-ul nu strică desktopul)
await p.evaluate(() => document.documentElement.classList.remove('tv-mode'));
const cards2 = await p.$$('.media-card');
let deskSeen = 0;
for (const c of cards2.slice(0, 6)) {
  const before = (await p.evaluate(() => window.__urls.length));
  await c.hover();
  await p.waitForTimeout(450);
  deskSeen += await p.evaluate((b) => window.__urls.slice(b).filter((u) => u.startsWith('RSC')).length, before);
}
rep('desktop: prefetch la hover funcționează în continuare', deskSeen >= 4, `${deskSeen} prefetch RSC la 6 hover-uri`);
await p.evaluate(() => document.documentElement.classList.add('tv-mode'));

// 11) fallback focus pentru Chromium <86 (fara :focus-visible)
const focusCss = await tv.evaluate(() => {
  const cands = [...document.querySelectorAll('[data-tv-focus]')].filter((e) => (e.tagName === 'A' || e.tagName === 'BUTTON') && !e.disabled);
  for (const e of cands) {
    e.focus();
    if (document.activeElement === e) {
      const o = getComputedStyle(e).outlineStyle + '/' + getComputedStyle(e).outlineWidth;
      e.blur();
      return o;
    }
  }
  return 'no-focusable';
});
rep('tv-mode: outline prezent la :focus (fallback <86)', !focusCss.startsWith('none') && focusCss !== 'missing' && focusCss !== 'no-focusable', focusCss);

await b.close();
console.log(`\nTV-PERF-PROBE: ${ok}/${total} OK`);
process.exit(ok === total ? 0 : 1);
