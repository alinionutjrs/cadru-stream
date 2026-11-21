import { webkit } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:3000';
const browser = await webkit.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
let bad = 0;
const ok = (c, n) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) bad++; };

// Shorts: doar slide-ul activ are iframe
await page.goto(BASE + '/shorts', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4000);
const iframes = await page.$$eval('.short-frame', (els) => els.filter((e) => e.tagName === 'IFRAME').length);
const placeholders = await page.$$eval('.short-placeholder', (els) => els.length);
ok(iframes === 1, `Shorts: un singur iframe activ (${iframes})`);
ok(placeholders === 9, `Shorts: 9 placeholder-e (${placeholders})`);
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(1500);
const iframes2 = await page.$$eval('.short-frame', (els) => els.filter((e) => e.tagName === 'IFRAME').length);
ok(iframes2 === 1, `Shorts: derulare → încă un singur iframe (${iframes2})`);

// Portal: Escape + click-afară
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.click('.nav-portal-anchor .nav-chip');
await page.waitForTimeout(400);
ok(await page.$('.portal-menu'), 'Portal se deschide');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
ok(!(await page.$('.portal-menu')), 'Portal: Escape închide');
await page.click('.nav-portal-anchor .nav-chip');
await page.waitForTimeout(400);
await page.mouse.click(400, 500);
await page.waitForTimeout(400);
ok(!(await page.$('.portal-menu')), 'Portal: click-afară închide');

// Mod TV toggle → /tv + clasa tv-mode; toggle off → /
await page.click('.nav-portal-anchor .nav-chip');
await page.waitForTimeout(300);
await page.evaluate(() => { [...document.querySelectorAll('.nav-chip')].find((el) => el.getAttribute('title')?.includes('Mod TV'))?.click(); });
await page.waitForTimeout(1500);
ok(page.url().includes('/tv'), `Mod TV: navigare la /tv (${page.url().split('/').pop()})`);
const tvClass = await page.evaluate(() => document.documentElement.classList.contains('tv-mode'));
ok(tvClass, 'Mod TV: clasa tv-mode activă');
await page.waitForTimeout(1000);
await page.evaluate(() => { [...document.querySelectorAll('.nav-chip')].find((el) => el.getAttribute('title')?.includes('Mod TV'))?.click(); });
await page.waitForTimeout(1500);
ok(!page.url().includes('/tv'), 'Mod TV off: înapoi în site');
const tvClassOff = await page.evaluate(() => !document.documentElement.classList.contains('tv-mode'));
ok(tvClassOff, 'Mod TV off: clasa eliminată');

// autoSkipIntro: ON → la următorul episod pornește de la ~95s
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);
await page.evaluate(() => {
  const raw = localStorage.getItem('cadru-next.preferences');
  const prefs = raw ? JSON.parse(raw) : {};
  // câmp plat (profilul default nu are prefix)
  localStorage.setItem('cadru-next.preferences', JSON.stringify({ ...prefs, autoSkipIntro: true }));
});
await page.goto(BASE + '/watch/tv/1396?s=1&e=2', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => { const v = document.querySelector('video'); return v && v.readyState >= 2; }, null, { timeout: 40000 }).catch(() => null);
await page.waitForTimeout(1500);
const t = await page.evaluate(() => document.querySelector('video')?.currentTime || 0);
ok(t >= 60, `Skip Intro: currentTime=${Math.round(t)}s (sărit la ~95s sau deja avansat)`);

console.log(bad === 0 ? 'AUDIT-FIX: OK' : `AUDIT-FIX: ${bad} probleme`);
await browser.close();
process.exit(bad === 0 ? 0 : 1);
