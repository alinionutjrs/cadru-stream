import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://localhost:3000/explore?type=movie', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const info = await p.evaluate(() => {
  const act = [...document.querySelectorAll('.nav-link')].map(a => ({ t: a.textContent, cls: a.className }));
  const cards = [...document.querySelectorAll('.media-card .card-frame')].slice(0, 12).map(c => {
    const cs = getComputedStyle(c);
    return { border: cs.borderColor, w: cs.borderWidth, outline: cs.outlineColor + ' ' + cs.outlineWidth, cls: c.className };
  });
  return { act, cards: cards.filter(c => c.border !== 'rgba(255, 255, 255, 0.06)' || c.outline.startsWith('rgb(255, 209')) };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
