import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const info = await p.evaluate(() => {
  const pill = document.querySelector('.nav-pill');
  const kids = [...(pill?.children || [])].map(el => {
    const r = el.getBoundingClientRect();
    return { cls: el.className.slice(0, 30), x: Math.round(r.x), right: Math.round(r.right), w: Math.round(r.width), visible: getComputedStyle(el).display !== 'none' };
  });
  const al = document.querySelector('.nav-link.active')?.getBoundingClientRect();
  return { pillX: Math.round(pill?.getBoundingClientRect().x), pillW: Math.round(pill?.getBoundingClientRect().width), kids, activeRect: al ? { x: Math.round(al.x), right: Math.round(al.right) } : null };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
