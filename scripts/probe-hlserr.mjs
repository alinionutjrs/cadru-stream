import { webkit } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:3000';
const browser = await webkit.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
page.on('pageerror', (e) => console.log('PAGEERR msg:', e.message.slice(0, 300), '\n  stack:', (e.stack || '').slice(0, 400), '\n---'));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('_rsc')) console.log('CONSOLE:', m.text().slice(0, 200)); });
await page.goto(BASE + '/watch/movie/1368337', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5000);
// navigare client rapidă în timpul încărcării HLS
await page.evaluate(() => { document.querySelector('[aria-label="Surse"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(500);
await page.evaluate(() => { [...document.querySelectorAll('.menu-row')].find((el) => (el.textContent || '').includes('VidSpark'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(2500);
await page.evaluate(() => { document.querySelector('[aria-label="Episoade"], [aria-label="Surse"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(300);
await page.goto(BASE + '/history', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
console.log('gata');
await browser.close();
