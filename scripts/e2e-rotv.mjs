import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:3000';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', (e) => { if (!/access control|\/api\/proxy\//.test(e.message)) errs.push(e.message); });
const rep = (name, ok, extra = '') => console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
let bad = 0;
const ok = (c, n, e = '') => { rep(n, c, e); if (!c) bad++; };

// 1) catalog
await p.goto(BASE + '/ro-tv', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForTimeout(4500);
ok((await p.$$('.ro-tv-card')).length >= 5, 'Catalog emisiuni randat');

// 2) episoade
await p.evaluate(() => document.querySelector('.ro-tv-card')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await p.waitForTimeout(4500);
ok((await p.$$('.ro-tv-episode')).length >= 3, 'Lista de episoade');

// 3) player multi-server (post 39311 — serverele vor varia în timp; citim din API)
const api = await (await fetch(BASE + '/api/veziaici?mode=post&id=39311')).json();
const srv = Array.isArray(api) ? api : (api.servers || []);
await p.goto(BASE + '/ro-tv/play/39311', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(5000);
const iframe = await p.$('.ro-tv-iframe');
const src = iframe ? await iframe.evaluate((el) => el.src) : '';
ok(!!iframe && !!srv.length && src.includes(new URL(srv[0].url).host), `Player încărcat = Server 1 (${srv.length} servere)`, src.slice(0, 55));
const chips = await p.$$('.ro-tv-servers .settings-chip');
const before = await p.evaluate(() => document.querySelector('.ro-tv-iframe')?.src || '');
if (srv.length >= 2) {
  ok(chips.length === srv.length, `Comutator de servere (${chips.length}/${srv.length})`);
  await p.evaluate(() => document.querySelectorAll('.ro-tv-servers .settings-chip')[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await p.waitForTimeout(1200);
  const after = await p.evaluate(() => document.querySelector('.ro-tv-iframe')?.src || '');
  ok(after && after !== before, 'Comutare Server 2 → alt iframe', after.slice(0, 55));
} else {
  ok(chips.length === 0, 'Episod cu 1 server — fără switcher (corect)', before.slice(0, 55));
}

// 4) episod fără servere → fallback curat
await p.goto(BASE + '/ro-tv/play/39296', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4500);
const note = (await p.textContent('body')) || '';
ok(note.includes('Niciun player') || note.includes('veziaici.net'), 'Fallback curat când episodul nu are player', note.slice(0, 80));

// 5) screenshot catalog
await p.goto(BASE + '/ro-tv', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4500);
await p.screenshot({ path: 'refs/local/rotv.png' });

console.log('Erori JS:', errs.length);
console.log(bad === 0 ? 'ROTV E2E: OK' : `ROTV E2E: ${bad} probleme`);
await b.close();
process.exit(bad === 0 ? 0 : 1);
