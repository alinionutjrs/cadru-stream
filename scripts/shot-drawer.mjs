import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
await p.evaluate(() => document.querySelectorAll('.nav-chip')[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(900);
await p.screenshot({ path: 'refs/local/drawer-mobile.png' });
// desktop și el
await p.setViewportSize({ width: 1440, height: 900 });
await p.evaluate(() => { document.querySelector('.drawer-close')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await p.waitForTimeout(400);
await p.evaluate(() => document.querySelectorAll('.nav-chip')[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(900);
await p.screenshot({ path: 'refs/local/drawer-desktop.png' });
await b.close();
console.log('gata');
