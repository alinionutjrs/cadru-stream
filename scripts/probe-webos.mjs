// Probe compatibilitate webOS: manifest PWA, iconițe, pachet webos/, redirect TV
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'fs';
const BASE = process.env.BASE || 'http://localhost:3000';
const results = [];
const rep = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };

// --- 1. Manifest PWA servit corect ---
const mres = await fetch(BASE + '/manifest.webmanifest');
rep('Manifest PWA servit (200)', mres.status === 200, String(mres.status));
const manifest = await mres.json().catch(() => null);
rep('Manifest valid: fullscreen + landscape + RO', !!manifest && manifest.display === 'fullscreen' && manifest.orientation === 'landscape' && manifest.lang === 'ro', manifest?.display);

// --- 2. Iconițe servite ---
for (const p of ['/icon-192.png', '/icon-512.png']) {
  const r = await fetch(BASE + p);
  rep(`Iconiță ${p} servită (200, png)`, r.status === 200 && (r.headers.get('content-type') || '').includes('png'), r.headers.get('content-type') || '?');
}

// --- 3. Manifest legat în HTML ---
const b = await chromium.launch();
const p1 = await b.newPage();
await p1.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
const manifestHref = await p1.evaluate(() => document.querySelector('link[rel="manifest"]')?.getAttribute('href') || '(lipsă)');
rep('Manifest legat în <head>', manifestHref.includes('manifest'), manifestHref);

// --- 4. Pachet webos/ valid pe disc (structura de instalare LG) ---
try {
  const info = JSON.parse(readFileSync('webos/appinfo.json', 'utf8'));
  rep('appinfo.json valid (id, type web, 1920x1080)', info.id === 'eu.cadru.stream' && info.type === 'web' && info.resolution === '1920x1080', `${info.id} · ${info.type}`);
  rep('Iconițe webOS prezente (icon, icon130, bg)', existsSync('webos/icon.png') && existsSync('webos/icon130.png') && existsSync('webos/bg.png'));
  const idx = readFileSync('webos/index.html', 'utf8');
  rep('index.html: redirect către /tv de producție', idx.includes('https://cadru-stream.vercel.app/tv'));
} catch (e) { rep('Pachet webos/ valid', false, String(e).slice(0, 80)); }
await b.close();

// --- 5. Redirecționarea webOS pe TV (UA real webOS) ---
const b2 = await chromium.launch();
const ctx = await b2.newContext({ userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.0.0 Safari/537.36 WebAppManager', viewport: { width: 1920, height: 1080 } });
const p2 = await ctx.newPage();
await p2.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await p2.waitForTimeout(2500);
rep('webOS UA: redirect / → /tv', p2.url().includes('/tv'), p2.url().slice(-28));
const badge = await p2.evaluate(() => document.body.textContent || '');
rep('Badge „LG webOS · mod TV" vizibil pe /tv', badge.includes('webOS'));
await b2.close();

const okCount = results.filter(Boolean).length;
console.log(`\nWEBOS PROBE: ${okCount}/${results.length} OK`);
process.exit(okCount === results.length ? 0 : 1);
