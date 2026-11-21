import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
for (const path of ['/', '/explore?type=movie', '/search?q=break', '/watchlist']) {
  await p.goto('http://localhost:3000' + path, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2800);
  const m = await p.evaluate(() => {
    const pill = document.querySelector('.nav-pill')?.getBoundingClientRect();
    const hc = document.querySelector('.hero-content')?.getBoundingClientRect();
    const logo = document.querySelector('.hero-logo')?.getBoundingClientRect();
    return {
      scrollW: document.scrollingElement.scrollWidth,
      innerW: window.innerWidth,
      overflow: document.scrollingElement.scrollWidth > window.innerWidth,
      pillRight: pill ? Math.round(pill.right) : null,
      heroRight: hc ? Math.round(hc.right) : null,
      logoRight: logo ? Math.round(logo.right) : null,
      activeLink: [...document.querySelectorAll('.nav-link')].filter(a => getComputedStyle(a).display !== 'none').map(a => a.textContent),
    };
  });
  console.log(path, JSON.stringify(m));
  await p.screenshot({ path: `refs/local/mob-${path.split('?')[0].replace(/\//g,'') || 'home'}.png` });
}
await b.close();
