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

console.log('Erori JS:', errs.length);
for (const e of errs) { console.log('  ' + e); bad++; }
console.log(bad === 0 ? 'VIDORA E2E: OK' : `VIDORA E2E: ${bad} probleme`);
await browser.close();
process.exit(bad === 0 ? 0 : 1);
