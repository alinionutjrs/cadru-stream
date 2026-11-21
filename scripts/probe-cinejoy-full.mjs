import { chromium } from 'playwright';
import fs from 'fs';

const OUT = 'refs/cinejoy';
fs.mkdirSync(OUT, { recursive: true });

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, userAgent: UA, locale: 'en-US' });
const page = await ctx.newPage();

async function dismissPromo() {
  await page.evaluate(() => {
    const cand = [...document.querySelectorAll('button, [role="button"], .close, [aria-label]')];
    for (const el of cand) {
      const t = ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).toLowerCase();
      if (/close|got it|maybe later|not now|✕|×|dismiss/.test(t)) { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; }
    }
    return false;
  }).catch(() => false);
}

async function dump(name, stylesSel) {
  await page.waitForTimeout(3500);
  await dismissPromo();
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await page.screenshot({ path: `${OUT}/${name}-full.png`, fullPage: true }).catch(() => {});
  fs.writeFileSync(`${OUT}/${name}.html`, await page.content());
  const data = await page.evaluate((sels) => {
    const pick = (el) => {
      if (!el) return null;
      const c = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { cls: el.className && String(el.className).slice(0, 200), font: c.fontFamily.slice(0, 120), size: c.fontSize, weight: c.fontWeight, color: c.color, bg: c.backgroundColor, bgImage: c.backgroundImage.slice(0, 200), radius: c.borderRadius, pad: c.padding, gap: c.gap, border: c.border.slice(0, 120), boxShadow: c.boxShadow.slice(0, 160), backdrop: c.backdropFilter, w: Math.round(r.width), h: Math.round(r.height), text: (el.textContent || '').trim().slice(0, 90) };
    };
    const out = {};
    for (const [k, sel] of Object.entries(sels)) { try { out[k] = pick(document.querySelector(sel)); } catch { out[k] = null; } }
    out.links = [...document.querySelectorAll('a')].slice(0, 40).map(a => ({ t: (a.textContent || '').trim().slice(0, 40), h: a.getAttribute('href') }));
    out.headings = [...document.querySelectorAll('h1,h2,h3')].slice(0, 25).map(h => ({ tag: h.tagName, t: (h.textContent || '').trim().slice(0, 80), cls: String(h.className).slice(0, 120) }));
    out.sections = [...document.querySelectorAll('section, [class*="row"], [class*="rail"], [class*="carousel"]')].slice(0, 20).map(s => ({ cls: String(s.className).slice(0, 140), kids: s.children.length }));
    out.sheets = [...document.styleSheets].map(s => s.href).filter(Boolean);
    out.bodyBg = getComputedStyle(document.body).backgroundColor;
    out.bodyFont = getComputedStyle(document.body).fontFamily;
    return out;
  }, stylesSel);
  fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(data, null, 1));
  console.log(`${name}: bg=${data.bodyBg} font=${(data.bodyFont || '').slice(0, 60)} sheets=${(data.sheets || []).length}`);
}

const SELS = {
  header: 'header, nav',
  navLink: 'header a, nav a',
  logo: 'header img, [class*="logo"]',
  btnPrimary: 'button[class*="primary"], a[class*="primary"], [class*="cta"]',
  hero: '[class*="hero"], [class*="banner"], main > section:first-child',
  heroTitle: '[class*="hero"] h1, [class*="banner"] h1, [class*="hero"] h2',
  rail: '[class*="rail"], [class*="row"], [class*="carousel"], section',
  card: '[class*="card"], [class*="poster"], [class*="tile"]',
  footer: 'footer',
  searchBtn: '[aria-label="Search"], [class*="search"]',
  settingsBtn: '[aria-label="Settings"]',
};

try {
  await page.goto('https://cinejoy.pk/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await dump('home', SELS);

  await page.goto('https://cinejoy.pk/movies', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await dump('movies', SELS);

  await page.goto('https://cinejoy.pk/series', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await dump('series', SELS);

  await page.goto('https://cinejoy.pk/lists', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await dump('lists', SELS);

  await page.goto('https://cinejoy.pk/shorts', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await dump('shorts', SELS);

  await page.goto('https://cinejoy.pk/settings', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await dump('settings', SELS);

  await page.goto('https://cinejoy.pk/history', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await dump('history', SELS);

  await page.goto('https://cinejoy.pk/calendar', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await dump('calendar', SELS);

  // Search overlay pe home
  await page.goto('https://cinejoy.pk/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3000);
  await dismissPromo();
  await page.evaluate(() => document.querySelector('[aria-label="Search"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(1200);
  await page.keyboard.type('break', { delay: 120 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/search.png` });
  fs.writeFileSync(`${OUT}/search.html`, await page.content());
  console.log('search capturat');

  // Detaliu: click prima card de pe home
  await page.evaluate(() => { const c = document.querySelector('[class*="card"] a, [class*="card"], [class*="poster"] a'); if (c) c.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await page.waitForTimeout(4000);
  await dismissPromo();
  await page.screenshot({ path: `${OUT}/detail.png` });
  await page.screenshot({ path: `${OUT}/detail-full.png`, fullPage: true }).catch(() => {});
  fs.writeFileSync(`${OUT}/detail.html`, await page.content());
  console.log('detail capturat, url=' + page.url());

  // Mobil home
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('https://cinejoy.pk/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3000);
  await dismissPromo();
  await page.screenshot({ path: `${OUT}/home-mobile.png` });
  await page.screenshot({ path: `${OUT}/home-mobile-full.png`, fullPage: true }).catch(() => {});
  console.log('mobile capturat');
} catch (e) {
  console.log('EROARE: ' + e.message.slice(0, 300));
}
await browser.close();
console.log('GATA');
