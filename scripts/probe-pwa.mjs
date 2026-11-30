// Probe PWA: service worker activ, cache offline, pagina /offline, meta iOS
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:3000';
const results = [];
const rep = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };

// 1. sw.js servit corect
const swRes = await fetch(BASE + '/sw.js');
const swText = await swRes.text();
rep('sw.js servit (200, JS)', swRes.status === 200 && (swRes.headers.get('content-type') || '').includes('javascript'), swRes.headers.get('content-type') || '?');
rep('SW: strategii de cache prezente', swText.includes('cacheFirst') && swText.includes('networkFirst') && swText.includes('staleWhileRevalidate'));
rep('SW: media EXCLUS din cache (proxy/resolve)', swText.includes('NEVER_CACHE') && swText.includes('api/proxy'));

// 2. registrație + control real în browser
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const swState = await p.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return 'unsupported';
  const reg = await navigator.serviceWorker.ready;
  return reg.active ? (navigator.serviceWorker.controller ? 'active+controlling' : 'active') : 'none';
});
rep('Service Worker activ și controlling', swState === 'active+controlling', swState);

// 3. iOS meta-tags
const ios = await p.evaluate(() => ({
  capable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content || '(lipsă)',
  title: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content || '(lipsă)',
  touch: !!document.querySelector('link[rel="apple-touch-icon"]'),
}));
rep('Meta-taguri iOS instalare (capable+title+touch-icon)', ios.capable === 'yes' && ios.title === 'CADRU' && ios.touch, JSON.stringify(ios));

// 4. ONLINE → încarcă home (cache-uiește pagina + postere)
await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
await p.waitForTimeout(2000);

// 5. OFFLINE → pagina /offline + home din cache
const ctx = p.context();
await ctx.setOffline(true);
await p.goto(BASE + '/offline', { waitUntil: 'domcontentloaded', timeout: 15000 });
const offlineTxt = (await p.textContent('body')) || '';
rep('OFFLINE: pagina /offline servită de SW', offlineTxt.includes('Ești offline'));
await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 15000 });
const homeTxt = (await p.textContent('body')) || '';
rep('OFFLINE: home din cache (pagini recente disponibile)', homeTxt.includes('CADRU'), `${homeTxt.length} chars`);
await ctx.setOffline(false);

// 6. SW nu interceptează proxy media (denylist în sursă)
rep('SW: /api/proxy + /api/resolve întotdeauna netrus', !swText.match(/proxy[^\n]*cacheFirst/i));

await b.close();
const ok = results.filter(Boolean).length;
console.log(`\nPWA PROBE: ${ok}/${results.length} OK`);
process.exit(ok === results.length ? 0 : 1);
