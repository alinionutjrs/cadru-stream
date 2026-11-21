import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.on('pageerror', e => console.log('PAGEERR:', e.message.slice(0,200)));
await p.goto('http://localhost:3000/watch/tv/1396?s=1&e=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6000);
await p.screenshot({ path: 'refs/local/dbg-watch.png' });
console.log('video:', await p.evaluate(() => !!document.querySelector('video')));
await b.close();
