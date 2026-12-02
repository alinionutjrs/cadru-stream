#!/usr/bin/env node
/**
 * PROBE NIGHTFLIX (§9.32) — „adaugă sursele și interfața" din github.com/FrizzleM/Nightflix:
 *  1. VidFast în picker-ul playerului (menu Servers) cu sub „VidFast · vidfast.vc"
 *  2. Selecția VidFast construiește iframe cu vidfast.vc (movie)
 *  3. Căutare: actori matching (chips) — API persons
 *  4. Căutare: click actor → titlurile lui (expansiune)
 *  5. API exclude: recomandări fără titlurile deja-vizionate
 *  6. Because You Watched: rând „Pentru că ai vizionat X" cu istoric seed-uit
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:3000';
let ok = 0, total = 0;
const rep = (name, cond, extra = '') => { total++; if (cond) ok++; console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };

// 5) API exclude (offline-ish: doar API)
const recRes = await fetch(`${BASE}/api/recommendations?basedOn=movie:27205&limit=12&exclude=movie%3A27205`);
const rec = await recRes.json();
const hasSeed = (rec.results || []).some((i) => `${i.kind}:${i.id}` === 'movie:27205');
rep('API exclude: seed-ul exclus din recomandări', recRes.ok && !hasSeed, `${(rec.results || []).length} rezultate`);

// 3) API persons
const q = encodeURIComponent('Ryan Gosling');
const searchRes = await fetch(`${BASE}/api/search?q=${q}`);
const search = await searchRes.json();
const rg = (search.persons || []).find((p) => p.name === 'Ryan Gosling');
rep('API: căutarea potrivește actori (persons)', Array.isArray(search.persons) && !!rg, (search.persons || []).map((p) => p.name).slice(0, 2).join(', '));

// 4) API titlurile actorului
let personTitles = [];
if (rg) {
  const pRes = await fetch(`${BASE}/api/search?person=${rg.id}`);
  personTitles = (await pRes.json()).results || [];
}
rep('API: titlurile actorului (combined_credits)', personTitles.length >= 5, `${personTitles.length} titluri`);

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });

// 6) Because You Watched: seed istoric pe profilul default (cheia = field)
await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.evaluate(() => {
  const now = Date.now();
  localStorage.setItem('cadru-next.history', JSON.stringify([
    { item: { kind: 'movie', id: 27205 }, time: 300, duration: 7200, updated: now - 1000, completed: false },
  ]));
});
await p.reload({ waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(4500);
const becauseTitle = await p.evaluate(() => [...document.querySelectorAll('.row-title')].map((t) => t.textContent).find((t) => t && t.startsWith('Pentru că ai vizionat')));
rep('Because You Watched: rând „Pentru că ai vizionat {titlu}"', !!becauseTitle, becauseTitle || 'lipsă');
const becauseCards = await p.evaluate(() => {
  const row = [...document.querySelectorAll('.row')].find((r) => r.querySelector('.row-title')?.textContent?.startsWith('Pentru că ai vizionat'));
  return row ? row.querySelectorAll('.media-card').length : 0;
});
rep('Because You Watched: rând populat (≥4 carduri)', becauseCards >= 4, `${becauseCards} carduri`);

// 1-2) VidFast în player: /watch/movie/27205 → menu Servers
await p.goto(`${BASE}/watch/movie/27205`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForTimeout(4000);
await p.evaluate(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(600);
// Servers e submeniu: Setări → cardul „Server"
await p.evaluate(() => [...document.querySelectorAll('.settings-card')].find((btn) => btn.textContent.includes('Server'))?.click());
await p.waitForTimeout(600);
const vidfastRow = await p.evaluate(() => [...document.querySelectorAll('.server-row')].some((r) => r.textContent.includes('VidFast')));
rep('player: sursă VidFast în meniul Servers', vidfastRow);
if (vidfastRow) {
  await p.evaluate(() => [...document.querySelectorAll('.server-row')].find((r) => r.textContent.includes('VidFast'))?.click());
  await p.waitForTimeout(2500);
  const frame = await p.evaluate(() => [...document.querySelectorAll('iframe')].some((f) => (f.src || '').includes('vidfast.vc/movie/27205')));
  rep('player: iframe VidFast vidfast.vc/movie/{id}?autoPlay=true', frame);
}

// 3-4) UI instant-search: chips actor + expansiune
await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(2500);
await p.fill('.instant-search input', 'Ryan Gosling');
await p.waitForTimeout(2500);
const chip = await p.evaluate(() => !!document.querySelector('.search-actor') && [...document.querySelectorAll('.search-actor-name')].some((n) => n.textContent === 'Ryan Gosling'));
rep('UI: chip actor Ryan Gosling în instant-search', chip);
if (chip) {
  await p.evaluate(() => [...document.querySelectorAll('.search-actor')].find((a) => a.textContent.includes('Ryan Gosling'))?.click());
  await p.waitForTimeout(1800);
  const actorHead = await p.evaluate(() => !!document.querySelector('.search-actor-head') && document.querySelector('.search-actor-head').textContent.includes('Ryan Gosling'));
  const actorLinks = await p.evaluate(() => document.querySelectorAll('.search-result').length);
  rep('UI: click actor → titlurile lui', actorHead && actorLinks >= 5, `${actorLinks} titluri`);
}

// 11) Nou & Popular: pagină + taburi + memento persistat
const nouStatus = await fetch(`${BASE}/nou`).then((r) => r.status).catch(() => 0);
rep('/nou răspunde 200', nouStatus === 200, `status ${nouStatus}`);
await p.goto(`${BASE}/nou`, { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(2500);
const tabsN = await p.evaluate(() => document.querySelectorAll('.nh-tab').length);
rep('Nou & Popular: 3 taburi (Tendințe/Apare curând/Amintiri)', tabsN === 3, `${tabsN} taburi`);
await p.evaluate(() => [...document.querySelectorAll('.nh-tab')].find((t) => t.textContent.includes('Apare curând'))?.click());
await p.waitForTimeout(700);
const bellCount = await p.evaluate(() => document.querySelectorAll('.nh-bell').length);
if (bellCount > 0) {
  await p.evaluate(() => document.querySelector('.nh-bell')?.click());
  await p.waitForTimeout(700);
  const stored = await p.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('cadru-next.reminders') || '[]'); } catch { return []; }
  });
  rep('Amintește-mi: memento salvat per profil', Array.isArray(stored) && stored.length >= 1, `${(stored || []).length} memento(uri)`);
  await p.evaluate(() => localStorage.removeItem('cadru-next.reminders'));
} else {
  rep('Amintește-mi: memento salvat per profil', false, 'niciun card „Apare curând"');
}

// 12) VidFast + istoric seed-uit (>10s) → iframe cu startAt (resume)
await p.evaluate(() => {
  localStorage.setItem('cadru-next.history', JSON.stringify([
    { item: { kind: 'movie', id: 27205 }, time: 900, duration: 7200, updated: Date.now() - 1000, completed: false, provider: 'vidfast' },
  ]));
});
await p.goto(`${BASE}/watch/movie/27205`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForTimeout(4000);
await p.evaluate(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(600);
await p.evaluate(() => [...document.querySelectorAll('.settings-card')].find((btn) => btn.textContent.includes('Server'))?.click());
await p.waitForTimeout(600);
await p.evaluate(() => [...document.querySelectorAll('.server-row')].find((r) => r.textContent.includes('VidFast'))?.click());
await p.waitForTimeout(2500);
let withStartAt = false;
for (let i = 0; i < 5 && !withStartAt; i++) {
  await p.waitForTimeout(1200);
  withStartAt = await p.evaluate(() => [...document.querySelectorAll('iframe')].some((f) => (f.src || '').includes('vidfast.vc/movie/27205') && (f.src || '').includes('startAt=900')));
}
const dbgSrc = await p.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => f.src.slice(0, 70)).join(' | ') || 'niciun iframe');
rep('VidFast: resume cu startAt din istoric', withStartAt, dbgSrc);
// sandbox anti pop-under pe ACELAȘI iframe (fără allow-popups)
const sandboxAttr = await p.evaluate(() => [...document.querySelectorAll('iframe')].find((f) => (f.src || '').includes('vidfast.vc'))?.getAttribute('sandbox') || '');
rep('VidFast: iframe sandbox fără allow-popups (scut pop-under Nightflix 3.0.1)', !!sandboxAttr && !sandboxAttr.includes('allow-popups') && sandboxAttr.includes('allow-scripts'), sandboxAttr || 'lipsește');
await p.evaluate(() => localStorage.removeItem('cadru-next.history'));

await b.close();
console.log(`\nNIGHTFLIX-PROBE: ${ok}/${total} OK`);
process.exit(ok === total ? 0 : 1);
