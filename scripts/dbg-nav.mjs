import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
for (const path of ['/?x=1', '/explore?type=movie', '/explore?type=tv', '/explore?type=anime']) {
  await p.goto('http://localhost:3000' + path, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1800);
  const act = await p.evaluate(() => [...document.querySelectorAll('.nav-link.active')].map(a => a.textContent));
  console.log(path, '→', JSON.stringify(act));
}
await b.close();
