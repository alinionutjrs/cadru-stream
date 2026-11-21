import { chromium } from 'playwright';
const BASE = process.argv[2] || 'http://localhost:3000';
import fs from 'fs';
fs.mkdirSync('refs/local', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
for (const [name, path] of [['home','/'],['movies','/explore?type=movie'],['search','/search?q=break'],['watchlist','/watchlist'],['settings','/settings'],['calendar','/calendar']]) {
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(()=>{});
  await page.waitForTimeout(3600);
  await page.screenshot({ path: `refs/local/${name}.png` });
  console.log(name, 'ok');
}
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.evaluate(() => { window.scrollTo(0, 1200); });
await page.waitForTimeout(1200);
await page.screenshot({ path: 'refs/local/home-rows.png' });
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.screenshot({ path: 'refs/local/home-mobile.png' });
await browser.close();
console.log('GATA');
