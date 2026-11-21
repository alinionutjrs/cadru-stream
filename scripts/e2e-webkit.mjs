import { webkit } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:3000';
const PAGES = ['/', '/explore', '/calendar', '/settings', '/diagnostics', '/watch/movie/1368337', '/watch/tv/1396?s=1&e=1', '/ro-tv', '/ro-tv/101', '/ro-tv/play/39311', '/tv', '/tv?tab=ro', '/shorts'];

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
  page.on('pageerror', (e) => { const t = e.message; if (/vidmoly|vkvideo|vk\.com|enumerateDevices|Protocols must match|frame with origin/i.test(t)) return; errs.push('PAGEERROR: ' + t.slice(0, 200)); });
  page.on('console', (m) => { const t = m.text(); if (m.type() !== 'error' || t.includes('net::')) return; if (/TLS handshake|vkvideo|vk\.com|vidmoly|access control|api\/proxy/i.test(t)) return; if (m.location()?.url && !m.location().url.includes('localhost')) return; errs.push('CONSOLE: ' + t.slice(0, 200)); });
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
