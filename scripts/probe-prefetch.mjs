#!/usr/bin/env node
/**
 * PROBE PREFETCH-PE-INTENȚIE:
 *  1. idle (2s, fără interacțiune)     → doar hero CTA prefetched (≤2 cereri, 1 URL unic —
 *     intenție de top conform docs; fără bombardare de la cele ~100 carduri)
 *  2. hover ținut pe un card           → ≥1 prefetch (dwell 120ms)
 *  3. hover repetat pe același card    → 0 (dedupe per sesiune)
 *  4. focus pe alt card (TV/D-pad)     → ≥1 prefetch instant
 *  5. touchstart pe alt card (mobil)   → ≥1 prefetch
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:3000';
let ok = 0, total = 0;
const rep = (name, cond, extra = '') => { total++; if (cond) ok++; console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
let watchRsc = 0;
p.on('request', (r) => {
  const u = decodeURIComponent(r.url());
  if (u.includes('_rsc=') && u.includes('/watch/')) watchRsc++;
});

await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(2500);
const before = watchRsc;
rep('idle: doar hero CTA (≤2 cereri)', before <= 2, `${before} cereri în 2.5s (bombardare viewport ar fi zeci)`);

// 2) hover ținut (dwell 120ms)
const card = p.locator('.media-card .card-link').first();
await card.hover();
await p.waitForTimeout(1200);
const afterHover = watchRsc;
rep('hover ținut → prefetch RSC', afterHover > before, `${afterHover - before} cereri noi`);

// 3) dedupe: hover repetat pe ACELAȘI card
await card.hover();
await p.waitForTimeout(800);
rep('dedupe: hover repetat → 0 cereri noi', watchRsc === afterHover, `${watchRsc - afterHover} cereri noi`);

// 4) focus pe un card diferit (instant, fără dwell)
const links = p.locator('.media-card .card-link');
const n = await links.count();
let focusIdx = -1;
for (let i = 1; i < Math.min(n, 8); i++) {
  const href = await links.nth(i).getAttribute('href');
  const firstHref = await links.first().getAttribute('href');
  if (href !== firstHref) { focusIdx = i; break; }
}
if (focusIdx > 0) {
  const pre = watchRsc;
  await links.nth(focusIdx).focus();
  await p.waitForTimeout(800);
  rep('focus D-pad → prefetch instant', watchRsc > pre, `${watchRsc - pre} cereri noi`);
} else {
  rep('focus D-pad → prefetch instant', false, 'card alternativ negăsit');
}

// 5) touchstart pe încă un card diferit
let touchIdx = -1;
const seen = new Set();
for (let i = 0; i < Math.min(n, 10); i++) {
  const href = await links.nth(i).getAttribute('href');
  seen.add(href);
  if (seen.size === 3) { touchIdx = i; break; }
}
if (touchIdx > 0) {
  const pre = watchRsc;
  await p.evaluate((idx) => document.querySelectorAll('.media-card .card-link')[idx].dispatchEvent(new Event('touchstart', { bubbles: true })), touchIdx);
  await p.waitForTimeout(900);
  rep('touchstart → prefetch', watchRsc > pre, `${watchRsc - pre} cereri noi`);
} else {
  rep('touchstart → prefetch', false, 'al treilea href unic negăsit');
}

await b.close();
console.log(`\nPREFETCH-PROBE: ${ok}/${total} OK`);
process.exit(ok === total ? 0 : 1);
