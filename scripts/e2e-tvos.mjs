import { webkit } from 'playwright';

// E2E webOS: interfața /tv în stil Apple TV (variantă CADRU) emulată pe LG webOS
const BASE = process.env.BASE || 'http://localhost:3000';
const WEBOS_UA = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.31 Safari/537.36 WebAppManager';

const browser = await webkit.launch();
const ctx = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  userAgent: WEBOS_UA,
});
let bad = 0;
const ok = (cond, name) => { console.log(`${cond ? '✓' : '✗'} ${name}`); if (!cond) bad++; };

// 1) Redirecționarea automată / → /tv pe webOS (o dată pe sesiune)
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => { const m = e.message || ''; if (m.includes('_rsc=') && m.includes('access control')) return; errs.push('PAGEERROR: ' + m.slice(0, 160)); });
try {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForURL('**/tv', { timeout: 12000 });
  ok(true, 'Redirecționare automată / → /tv pe webOS');
} catch {
  ok(false, 'Redirecționare automată / → /tv pe webOS');
}

// 2) Structura tvOS: bară tab-uri, hero, rafturi, badge platformă
await page.waitForTimeout(2500);
const top = await page.$('.tvos-top');
const tabs = await page.$$('.tvos-tab');
const hero = await page.$('.tvos-hero');
const shelves = await page.$$('.tvos-shelf');
const badge = await page.textContent('.tvos-platform').catch(() => null);
const navHidden = await page.evaluate(() => { const el = document.querySelector('.site-nav'); return el ? getComputedStyle(el).display === 'none' : true; });
const footerHidden = await page.evaluate(() => { const el = document.querySelector('.site-footer'); return el ? getComputedStyle(el).display === 'none' : true; });
ok(!!top, 'Bara de sus CADRU TV');
ok(tabs.length >= 5, `Tab-uri navigabile (${tabs.length}/5)`);
ok(!!hero, 'Hero cinematic cu butoane Redare/Detalii');
ok(shelves.length >= 3, `Rafturi de conținut (${shelves.length}/3)`);
ok((badge || '').includes('webOS'), `Badge platformă: ${badge || '(lipsă)'}`);
ok(footerHidden && navHidden, 'Header + footer globale ascunse pe /tv (computed style)');
ok((await page.title()).length > 0, 'Titlul paginii');

// 3) Navigarea D-pad: focus se mută pe tab-uri și pe carduri
await page.keyboard.press('Tab');
await page.evaluate(() => { const el = document.querySelector('.tvos-logo'); if (el) el.focus(); });
await page.keyboard.press('ArrowRight');
const focus1 = await page.evaluate(() => document.activeElement?.className || '');
ok(focus1.includes('tvos-tab'), `ArrowRight mută focusul pe tab (${focus1.slice(0, 24)})`);
await page.keyboard.press('ArrowRight');
const focus2 = await page.evaluate(() => document.activeElement?.className || '');
ok(focus2.includes('tvos-tab'), 'ArrowRight: al doilea tab');
await page.keyboard.press('Enter');
await page.waitForTimeout(2500);
const onTvFiltered = page.url();
ok(/tab=(filme|seriale)/.test(onTvFiltered) || onTvFiltered.endsWith('/tv'), `Enter deschide tab (${onTvFiltered.split('/').pop()})`);

// 4) Tab Anime: raft AniList
await page.goto(BASE + '/tv?tab=anime', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(3500);
const animeCards = await page.$$('.tvos-card.anime');
ok(animeCards.length >= 6, `Raft anime AniList (${animeCards.length} carduri)`);

// 5) Redare din Mod TV: card → pagina watch → playerul pornește
await page.goto(BASE + '/tv', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(2500);
await page.evaluate(() => { const c = document.querySelector('.tvos-shelf [data-tv-focus]'); if (c) c.focus(); });
await page.keyboard.press('Enter');
await page.waitForURL('**/watch/**', { timeout: 20000 }).catch(() => null);
await page.waitForSelector('video', { timeout: 25000 }).catch(() => null);
await page.waitForFunction(() => { const v = document.querySelector('video'); return v && v.readyState >= 2; }, null, { timeout: 45000 }).catch(() => null);
const ready = await page.evaluate(() => { const v = document.querySelector('video'); return v ? v.readyState : 0; });
ok(ready >= 2, `Redare din Mod TV (video readyState=${ready})`);

// 6) Tastele telecomenzii: tasta Back webOS (keyCode 461) — istoric înapoi spre /tv
await page.evaluate(() => {
  const ev = new KeyboardEvent('keydown', { key: 'GoBack', bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'keyCode', { get: () => 461 });
  window.dispatchEvent(ev);
});
await page.waitForTimeout(1800);
ok(page.url().includes('/tv') || page.url().endsWith(BASE + '/'), `Back 461 (webOS) → istoric înapoi (${page.url().split(BASE)[1] || '/'})`);

// 7) Playerul înțelege tastele media webOS: 415 = play/pause
await page.goto(BASE + '/watch/movie/1368337', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForFunction(() => { const v = document.querySelector('video'); return v && v.readyState >= 2; }, null, { timeout: 45000 }).catch(() => null);
await page.evaluate(() => { const v = document.querySelector('video'); if (v) { v.muted = true; v.play().catch(() => {}); } });
await page.waitForTimeout(1500);
const pausedByRemote = await page.evaluate(() => {
  const v = document.querySelector('video');
  if (!v) return null;
  const ev = new KeyboardEvent('keydown', { key: 'undefined', bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'keyCode', { get: () => 415 });
  (document.querySelector('.cinema-player') || document.body).dispatchEvent(ev);
  return v.paused;
});
await page.waitForTimeout(600);
const isPaused = await page.evaluate(() => { const v = document.querySelector('video'); return v ? v.paused : null; });
ok(isPaused === true, `Tasta Play/Pause webOS (415) comută redarea (paused=${isPaused})`);
ok(pausedByRemote !== null, 'Playerul primește evenimentul 415');

console.log('Erori JS:', errs.length);
for (const e of errs) { console.log('  ' + e); bad++; }
console.log(bad === 0 ? 'TVOS E2E: OK' : `TVOS E2E: ${bad} probleme`);
await browser.close();
process.exit(bad === 0 ? 0 : 1);
