import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto('http://localhost:3000/watch/tv/1396?s=1&e=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.evaluate(() => document.querySelectorAll('.nav-chip')[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(500);
const portal = await p.evaluate(() => [...document.querySelectorAll('.portal-item')].map(i => (i.textContent||'').trim().slice(0,30)));
console.log('portal items:', JSON.stringify(portal));
await p.evaluate(() => [...document.querySelectorAll('.portal-item')].find((i) => (i.textContent || '').includes('Setări'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(700);
const info = await p.evaluate(() => ({
  drawer: !!document.querySelector('.settings-drawer'),
  prefControls: !!document.querySelector('.pref-controls'),
  controls: [...document.querySelectorAll('.pref-control')].map(c => (c.textContent||'').trim().slice(0,20)),
}));
console.log(JSON.stringify(info, null, 1));
await b.close();
