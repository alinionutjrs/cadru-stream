import { webkit } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:3000';
const PAGES = ['/', '/explore', '/calendar', '/settings', '/diagnostics', '/watch/movie/1368337', '/watch/tv/1396?s=1&e=1'];

const browser = await webkit.launch();
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  isMobile: true, hasTouch: true,
});
let total = 0;
for (const P of PAGES) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message.slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('net::')) errs.push('CONSOLE: ' + m.text().slice(0, 200)); });
  try {
    await page.goto(BASE + P, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(6000);
    const txt = await page.textContent('body');
    const appErr = /Application error/i.test(txt || '');
    console.log(`${P.padEnd(26)} chars:${String(txt?.length).padStart(5)} appErr:${appErr} erori:${errs.length}`);
    for (const e of errs) { console.log('   ' + e); total++; }
  } catch (e) { console.log(`${P} NAV-FAIL: ${e.message.slice(0,150)}`); total++; }
  await page.close();
}
console.log(`TOTAL ERORI: ${total}`);
await browser.close();
