import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://localhost:3000/search?q=break', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const info = await p.evaluate(() => {
  const t = document.querySelector('.card-title');
  const cs = t ? getComputedStyle(t) : null;
  const r = t?.getBoundingClientRect();
  return { exists: !!t, display: cs?.display, color: cs?.color, fontSize: cs?.fontSize, webkitLineClamp: cs?.webkitLineClamp, rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null, text: t?.textContent, parentCls: t?.parentElement?.className };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
