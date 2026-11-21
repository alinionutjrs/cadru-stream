import { chromium } from 'playwright';

const BASE = process.argv[2] || 'http://localhost:3000';
const results = [];
const rep = (name, ok) => { results.push({ name, ok }); console.log(`${ok ? '✓' : '✗'} ${name}`); };
const click = (sel) => page.evaluate((s) => document.querySelector(s)?.dispatchEvent(new MouseEvent('click', { bubbles: true })), sel);
const clickAll = (sel, i) => page.evaluate(({ s, i }) => document.querySelectorAll(s)[i]?.dispatchEvent(new MouseEvent('click', { bubbles: true })), { s: sel, i });
const txt = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent || '', sel);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { if (!/access control checks|\/api\/proxy\//.test(e.message)) errors.push(e.message); });

await page.goto(`${BASE}/watch/tv/1396?s=1&e=1`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('video', { timeout: 30000 }).catch(() => null);
await page.waitForTimeout(4000);

// 1) bara de comenzi: roata există; nu există Surse/Subtitrări separate
rep('Roata Setări prezentă', await page.$('button.ctrl[aria-label="Setări"]') !== null);
rep('Fără buton Surse separat', await page.$('[aria-label="Surse"]') === null);
rep('Fără buton Subtitrări separat', await page.$('[aria-label="Subtitrări"]') === null);

// 2) roata → sheet Settings cu grid 2×2
await click('button.ctrl[aria-label="Setări"]');
await page.waitForTimeout(600);
rep('Sheet Settings deschis', await page.$('.settings-grid') !== null);
rep('Grid 2×2: 4 carduri', (await page.$$('.settings-card')).length === 4);
rep('Rows sub grid: ≥4', (await page.$$('.player-menu .menu-row')).length >= 4);
rep('Buton CLOSE în sheet', (await txt('.player-menu')).includes('CLOSE'));

// 3) cardul SUBTITRĂRI (al 3-lea) → panou Subtitrări
await clickAll('.settings-card', 2);
await page.waitForTimeout(600);
const subsTxt = await txt('.player-menu');
rep('Panou Subtitrări + Customize', subsTxt.includes('Customize'));
rep('Row Off + Upload + Sync', subsTxt.includes('Off') && subsTxt.includes('Încarcă subtitrare') && subsTxt.includes('Sync subtitle to audio'));
rep('Search limbi prezent', await page.$('.lang-search input') !== null);
const langRows = await page.$$('.lang-group .server-row.lang');
rep(`Rânduri limbi (${langRows.length})`, langRows.length >= 1);

// 4) expand limbă → versiuni cu check
if (langRows.length) {
  await clickAll('.lang-group .server-row.lang', 0);
  await page.waitForTimeout(500);
  rep(`Expand versiuni (${(await page.$$('.server-row.version')).length})`, (await page.$$('.server-row.version')).length >= 1);
}

// 5) Customize → panoul de aspect
await click('.player-menu-action');
await page.waitForTimeout(500);
rep('Panou Customize (aspect) deschide', await page.$('.player-menu') !== null);

// 6) CLOSE → roata → card Subtitrări → row Sync
await click('.sheet-close');
await page.waitForTimeout(400);
rep('CLOSE închide sheet-ul', await page.$('.player-menu') === null);
await click('button.ctrl[aria-label="Setări"]');
await page.waitForTimeout(400);
await clickAll('.settings-card', 2);
await page.waitForTimeout(400);
await page.evaluate(() => [...document.querySelectorAll('.server-row')].find(r => r.textContent.includes('Sync subtitle to audio'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(500);
const syncTxt = await txt('.player-menu');
rep('Panou Sync: orb + lead', (await page.$('.sync-orb')) !== null && syncTxt.includes('sincrone'));
rep('Sync: buton Start sync prezent', (await page.$('.sync-start')) !== null);

// 7) CLOSE → Settings rows: Sleep/Party/Playback/Subtitle Settings
await click('.sheet-close');
await page.waitForTimeout(400);
await click('button.ctrl[aria-label="Setări"]');
await page.waitForTimeout(500);
const setTxt = await txt('.player-menu');
rep('Rows Sleep/Party/Playback/Subtitle', ['Sleep Timer', 'Watch Party', 'Playback Settings', 'Subtitle Settings'].every(t => setTxt.includes(t)));

// 8) Playback sheet: chips viteză + salt
await page.evaluate(() => [...document.querySelectorAll('.player-menu .menu-row')].find(r => r.textContent.includes('Playback Settings'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(500);
const pbTxt = await txt('.player-menu');
rep('Playback: viteză + pas de salt + resetare', pbTxt.includes('Viteză de redare') && pbTxt.includes('Pas de salt') && pbTxt.includes('Resetează la valorile implicite'));

console.log(`\nErori JS: ${errors.length}`);
errors.slice(0, 3).forEach(e => console.log('  ' + e.slice(0, 160)));
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} OK`);
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
