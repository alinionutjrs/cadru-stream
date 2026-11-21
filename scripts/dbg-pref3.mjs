import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.on('console', (m) => console.log('CON:', m.text().slice(0, 120)));
await p.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded' });
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('cadru-next.preferences', JSON.stringify({ preferredServer: 'vidsrc' })); });
await p.goto('http://localhost:3000/watch/tv/1396?s=1&e=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(8000);
const st = await p.evaluate(() => ({
  video: !!document.querySelector('video'),
  iframe: [...document.querySelectorAll('iframe')].map(f => (f.src||'').slice(0,70)).slice(0,3),
  status: (document.querySelector('.player-status-message') || document.querySelector('[class*="status"]') || {}).textContent,
  bodyHas: (document.body.textContent||'').includes('Orion'),
}));
console.log('STATE:', JSON.stringify(st));
await p.evaluate(() => localStorage.clear());
await b.close();
