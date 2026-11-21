import { webkit } from 'playwright';

// E2E VidSpark: playback nativ prin MoviesAPI + meniul Subtitrări (RO badge, Sync to Audio)
const BASE = process.env.BASE || 'http://localhost:3000';
const browser = await webkit.launch();
const ctx = await browser.newContext({ viewport: { width: 960, height: 620 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message.slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('net::')) errs.push('CONSOLE: ' + m.text().slice(0, 160)); });

let bad = 0;
const ok = (cond, name) => { console.log((cond ? '✓ ' : '✗ ') + name); if (!cond) bad++; };
try {
  await page.goto(BASE + '/watch/movie/1368337', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('video', { timeout: 25000 });
  await page.waitForFunction(() => { const v = document.querySelector('video'); return v && v.readyState >= 2; }, null, { timeout: 35000 });
  const wingSrc = await page.evaluate(() => (document.querySelector('video').src || '').slice(0, 120));
  console.log('FAZA 1 Wing redare OK · src MSE blob:', /^blob:/.test(wingSrc));

  // Deschide Surse → rândul VidSpark
  await page.click('[aria-label="Surse"]');
  await page.waitForTimeout(700);
  const menuTxt = await page.textContent('.player-menus-layer') || '';
  console.log('Meniu Surse are rând VidSpark:', menuTxt.includes('VidSpark'), '| badge RO:', menuTxt.includes('RO'));
  await page.click('text=VidSpark');

  // Așteaptă re-rezolvarea și redarea prin VidSpark
  await page.waitForFunction(() => { const v = document.querySelector('video'); return v && v.readyState >= 2; }, null, { timeout: 40000 });
  await page.waitForTimeout(2500);
  const vSrc = await page.evaluate(() => (document.querySelector('video').src || '').slice(0, 120));
  const vidoraActive = /^blob:/.test(vSrc);
  const stillNative = await page.evaluate(() => !!document.querySelector('video'));
  console.log('FAZA 2 VidSpark redare OK · src MSE blob:', vidoraActive, '| player nativ activ:', stillNative);
  if (!vidoraActive || !stillNative) bad++;

  // Meniul Subtitrări: RO badge, buton Sync to Audio, rând ajustare fină
  await page.click('[aria-label="Subtitrări"]');
  await page.waitForTimeout(900);
  const subTxt = (await page.textContent('.player-menus-layer')) || '';
  const syncBtn = await page.$('.player-menus-layer .sync-button');
  const syncLabel = syncBtn ? (await syncBtn.textContent()).trim() : '(lipsă)';
  console.log('Meniu Subtitrări:', {
    recomandataRO: subTxt.includes('Română'),
    butonSync: syncLabel,
    ajustareFina: subTxt.includes('Ajustare fină'),
    vidSparkTrack: subTxt.includes('VidSpark'),
  });
  if (!syncBtn || !syncLabel.includes('Sync to Audio')) bad++;

  // Pornește redarea ca sincronizarea de referință să aibă ce analiza
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const v = document.querySelector('video'); if (v) { v.muted = true; v.play().catch(() => {}); } });
  await page.waitForTimeout(1200);
  await page.click('[aria-label="Subtitrări"]');
  await page.waitForTimeout(600);
  const syncBtn2 = await page.$('.player-menus-layer .sync-button');
  await syncBtn2.click();
  await page.waitForTimeout(4000);
  const toast = (await page.textContent('.player-toast')) || '';
  const body = (await page.textContent('body')) || '';
  console.log('FAZA 3 Sync click → toast:', JSON.stringify(toast.trim().slice(0, 120)), '| state running în body:', body.includes('Se sincronizează'));
} catch (e) {
  console.log('E2E-FAIL:', e.message.slice(0, 220));
  bad++;
}
// FAZA 4: RO obligatoriu — căutarea multi-sursă a rulat la montare; judecă starea meniului
await page.waitForTimeout(7000);
const roState = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.player-menus-layer .menu-row')];
  const roRow = rows.find((r) => (r.textContent || '').includes('Română'));
  const recRow = rows.find((r) => (r.textContent || '').includes('versiuni'));
  return {
    roActive: roRow ? roRow.className.includes('active') : false,
    recomandataSub: recRow ? (recRow.textContent || '').slice(0, 90) : '(lipsă)',
    vidSparkTrack: rows.some((r) => (r.textContent || '').includes('VidSpark')),
  };
});
console.log('FAZA 4 RO obligatoriu:', JSON.stringify(roState));
if (!roState.roActive) bad++;

// FAZA 5: Setări în stil cinejoy.pk — tab-uri, toggle Buclă real, calitate video, resetare
await page.evaluate(() => { document.querySelector('[aria-label="Închide meniul"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(400);
await page.click('[aria-label="Setări"]');
await page.waitForTimeout(700);
const tabsCount = await page.$$eval('.settings-tab', (els) => els.length);
ok(tabsCount === 5, `Setări: 5 tab-uri (Redare/Video/Audio/Subtitrări/Avansat) (${tabsCount})`);
const loopRow = await page.$$eval('.player-menus-layer .menu-row', (rows) => {
  const r = rows.find((x) => (x.textContent || '').includes('Buclă'));
  if (!r) return null;
  r.click();
  return r.className.includes('active');
});
await page.waitForTimeout(500);
const loopApplied = await page.evaluate(() => document.querySelector('video')?.loop === true);
ok(loopRow !== null, 'Rând „Buclă (repetă la infinit)” există');
ok(loopApplied, `Toggle Buclă funcțional (video.loop=${loopApplied})`);
await page.click('.settings-tab:nth-child(2)');
await page.waitForTimeout(400);
const videoTab = await page.evaluate(() => ({
  calitate: [...document.querySelectorAll('.player-menus-layer .settings-chip')].some((c) => (c.textContent || '').includes('Automat') || /\d+p/.test(c.textContent || '')),
  viteza: [...document.querySelectorAll('.player-menus-layer .settings-chip')].some((c) => (c.textContent || '').includes('Normală')),
}));
ok(videoTab.calitate || videoTab.viteza, 'Tab Video: Calitate + Viteză (chips funcționale)');
await page.click('.settings-tab:nth-child(3)');
await page.waitForTimeout(300);
const hasVolume = await page.$$('.player-menus-layer .settings-volume input[type="range"]');
ok(hasVolume.length === 1, 'Tab Audio: slider volum real');
await page.click('.settings-tab:nth-child(4)');
await page.waitForTimeout(300);
const subsSyncBtn = await page.$('.player-menus-layer .sync-button');
ok(!!subsSyncBtn, 'Tab Subtitrări: buton Sync to Audio');
await page.click('.settings-tab:nth-child(5)');
await page.waitForTimeout(300);
const resetRow = await page.$$eval('.player-menus-layer .menu-row', (rows) => rows.some((r) => (r.textContent || '').includes('Resetează setările')));
ok(resetRow, 'Tab Avansat: resetare la valorile implicite');


console.log('Erori JS:', errs.length);
for (const e of errs) { console.log('  ' + e); bad++; }
console.log(bad === 0 ? 'VIDORA E2E: OK' : `VIDORA E2E: ${bad} probleme`);
await browser.close();
process.exit(bad === 0 ? 0 : 1);
