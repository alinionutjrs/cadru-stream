import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded' });
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('cadru-next.preferences', JSON.stringify({ preferredServer: 'vidsrc' })); });
await p.goto('http://localhost:3000/watch/tv/1396?s=1&e=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6000);
const st = await p.evaluate(() => ({
  hasNativeVideo: !!document.querySelector('video.player-video'),
  iframe: [...document.querySelectorAll('iframe')].map(f => (f.src || '').slice(0, 60)).slice(0, 3),
  status: (document.querySelector('.player-status, [class*="status"]')?.textContent || '').slice(0, 80),
}));
console.log(JSON.stringify(st, null, 1));
await p.evaluate(() => localStorage.clear());
await b.close();
