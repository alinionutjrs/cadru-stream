#!/usr/bin/env node
/**
 * PROBE VIZIBILITATE SETĂRI (§9.29) — research: 1-2 click-uri max, entry direct în top bar:
 *  1. buton direct în nav (aria-label Setări) → deschide sertarul în 1 CLICK
 *  2. sertar: quick-nav cu 4 chips → click = scroll efectiv la secțiune
 *  3. portalul păstrează „Setări" (calea meniu rămâne)
 *  4. footer: link „⚙ Setări" → /settings 200 cu 4 secțiuni .settings-card
 *  5. Mod TV: tab „Setări" în bara tvos → /settings
 *  6. etichete secțiuni în sertar (h3) prezente
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:3000';
let ok = 0, total = 0;
const rep = (name, cond, extra = '') => { total++; if (cond) ok++; console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(2500);

// 1) buton direct → sertar în 1 click
const direct = await p.$('button[aria-label="Setări"], .nav-chip-settings');
rep('buton direct „Setări" în top bar', !!direct);
await p.evaluate(() => document.querySelector('.nav-chip-settings')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(700);
rep('1 click → sertarul se deschide', await p.evaluate(() => !!document.querySelector('.settings-drawer')));

// 2) quick-nav: 4 chips + scroll efectiv
const quick = await p.evaluate(() => document.querySelectorAll('.drawer-quick').length);
rep('quick-nav: 4 chips în sertar', quick === 4, `${quick} chips`);
const sc0 = await p.evaluate(() => document.querySelector('.drawer-body')?.scrollTop || 0);
await p.evaluate(() => [...document.querySelectorAll('.drawer-quick')].find((q) => q.textContent.includes('Subtitrări'))?.click());
await p.waitForTimeout(900);
const sc1 = await p.evaluate(() => document.querySelector('.drawer-body')?.scrollTop || 0);
rep('click quick-nav → scroll la secțiune', sc1 > sc0, `${Math.round(sc0)}→${Math.round(sc1)}px`);
await p.evaluate(() => document.querySelector('.drawer-close')?.click());
await p.waitForTimeout(500);

// 3) portal: „Setări" rămâne (cale meniu)
await p.evaluate(() => document.querySelector('.nav-portal-anchor .nav-chip')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(600);
const portalSettings = await p.evaluate(() => [...document.querySelectorAll('.portal-item')].some((i) => (i.textContent || '').includes('Setări')));
rep('portal: intrare „Setări" păstrată', portalSettings);
await p.evaluate(() => document.querySelector('.portal-menu')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
await p.waitForTimeout(400);

// 4) footer → /settings
const footerLink = await p.evaluate(() => !!document.querySelector('a.footer-settings[href="/settings"]'));
rep('footer: link „⚙ Setări"', footerLink);
const r = await fetch(`${BASE}/settings`);
const settingsHtml = await r.text();
const cards = (settingsHtml.match(/settings-card/g) || []).length;
rep('/settings 200 + 4 secțiuni', r.status === 200 && cards >= 4, `${cards} .settings-card`);

// 5) Mod TV: tab Setări
const tvHtml = await (await fetch(`${BASE}/tv`)).text();
rep('Mod TV: tab „Setări" în bara tvos', tvHtml.includes('href="/settings"') && tvHtml.includes('Setări'));

// 6) etichetele h3 din sertar
const drawerHtml = await p.evaluate(() => { document.querySelector('.nav-chip-settings')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); return ''; });
await p.waitForTimeout(600);
const h3s = await p.evaluate(() => [...document.querySelectorAll('.settings-drawer h3')].map((h) => h.textContent.trim()));
rep('sertar: 4 secțiuni cu h3', h3s.length === 4, h3s.join(' · '));

// 7) buton „Închide" VIZIBIL pe desktop și mobil (width>0, în viewport, etichetat)
const closeBox = await p.evaluate(() => {
  const e = document.querySelector('.settings-drawer .drawer-close');
  if (!e) return null;
  const b = e.getBoundingClientRect();
  return { w: b.width, ok: b.width > 60 && b.right <= innerWidth && b.left >= 0, text: e.textContent.trim() };
});
rep('buton „Închide" etichetat + vizibil (desktop)', !!closeBox && closeBox.ok, closeBox ? `${closeBox.text} ${Math.round(closeBox.w)}px` : 'lipsește');
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(400);
const closeBoxM = await p.evaluate(() => {
  const e = document.querySelector('.settings-drawer .drawer-close');
  if (!e) return null;
  const b = e.getBoundingClientRect();
  return { w: b.width, ok: b.width > 60 && b.right <= innerWidth && b.left >= 0 };
});
rep('buton „Închide" vizibil pe mobil 390px', !!closeBoxM && closeBoxM.ok, closeBoxM ? `${Math.round(closeBoxM.w)}px` : 'lipsește');
await p.setViewportSize({ width: 1440, height: 900 });

// 8) Escape + backdrop închid sertarul
await p.evaluate(() => document.querySelector('.settings-drawer')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
await p.waitForTimeout(500);
rep('Escape închide sertarul', await p.evaluate(() => !document.querySelector('.settings-drawer')));
await p.evaluate(() => document.querySelector('.nav-chip-settings')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(500);
await p.mouse.click(200, 450);
await p.waitForTimeout(500);
rep('click pe fundal (backdrop) închide sertarul', await p.evaluate(() => !document.querySelector('.settings-drawer')));

// 9) /settings pagină: buton „Ieși" vizibil
const exitHtml = await (await fetch(`${BASE}/settings`)).text();
rep('/settings: buton „Ieși din setări" prezent', exitHtml.includes('settings-exit') && exitHtml.includes('Ieși din setări'));

await b.close();
console.log(`\nSETTINGS-VIS-PROBE: ${ok}/${total} OK`);
process.exit(ok === total ? 0 : 1);
