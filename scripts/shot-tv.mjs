import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:3000';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/108.0 Safari/537.36 WebAppManager' });
const p = await ctx.newPage();
await p.goto(BASE + '/tv', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6000);
const tokens = await p.evaluate(() => ({
  bg: getComputedStyle(document.documentElement).getPropertyValue('--nf-bg').trim(),
  accent: getComputedStyle(document.documentElement).getPropertyValue('--cj-accent').trim(),
  btn: (() => { const el = document.querySelector('.tvos-hero-actions .tvos-btn'); return el ? getComputedStyle(el).backgroundColor : '(lipsă)'; })(),
  tab: (() => { const el = document.querySelector('.tvos-tab.active'); return el ? getComputedStyle(el).backgroundColor : '(lipsă)'; })(),
  posterAnim: (() => { const el = document.querySelector('.tvos-poster'); return el ? getComputedStyle(el).animationName : '(lipsă)'; })(),
}));
console.log(JSON.stringify(tokens, null, 1));
await p.screenshot({ path: 'refs/local/tv-netflin.png', clip: { x: 0, y: 0, width: 1920, height: 1080 } });
await b.close();
