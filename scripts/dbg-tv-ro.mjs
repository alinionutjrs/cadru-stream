import { webkit } from 'playwright';
const b = await webkit.launch();
const ctx = await b.newContext({ userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/126 Safari/537.36 SmartTV', viewport: { width: 1280, height: 720 } });
const p = await ctx.newPage();
await p.goto((process.argv[2] || process.env.BASE || 'http://localhost:3000') + '/tv?tab=ro', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForTimeout(6000);
const st = await p.evaluate(() => ({
  cards: document.querySelectorAll('.tvos-card').length,
  firstTitle: (document.querySelector('.tvos-card-title')?.textContent || '').slice(0, 40),
  activeTab: (document.querySelector('.tvos-tab.active')?.textContent || '').trim(),
}));
console.log(JSON.stringify(st));
await p.screenshot({ path: 'refs/local/tv-ro.png' });
await b.close();
