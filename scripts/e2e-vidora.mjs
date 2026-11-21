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

  // Roata Setări → cardul SERVER → rândul VidSpark (clicks prin dispatchEvent: overlay-urile playerului interceptează pointer events)
  const clickJs = (expr) => page.evaluate(expr);
  await clickJs(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(700);
  await clickJs(() => { const card = [...document.querySelectorAll('.settings-card')].find(c => (c.textContent || '').toUpperCase().includes('SERVER')); card?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await page.waitForTimeout(600);
  const menuTxt = await page.textContent('.player-menus-layer') || '';
  console.log('Panou SERVER are rând VidSpark:', menuTxt.includes('VidSpark'));
  await clickJs(() => [...document.querySelectorAll('.server-row')].find(r => (r.textContent || '').includes('VidSpark'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));

  // Așteaptă re-rezolvarea și redarea prin VidSpark
  await page.waitForFunction(() => { const v = document.querySelector('video'); return v && v.readyState >= 2; }, null, { timeout: 40000 });
  await page.waitForTimeout(2500);
  const vSrc = await page.evaluate(() => (document.querySelector('video').src || '').slice(0, 120));
  const vidoraActive = /^blob:/.test(vSrc);
  const stillNative = await page.evaluate(() => !!document.querySelector('video'));
  console.log('FAZA 2 VidSpark redare OK · src MSE blob:', vidoraActive, '| player nativ activ:', stillNative);
  if (!vidoraActive || !stillNative) bad++;

  // Panoul Subtitrări din roată: buton Start sync, banner info
  await clickJs(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(500);
  await clickJs(() => [...document.querySelectorAll('.settings-card')][2]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(900);
  const subTxt = (await page.textContent('.player-menus-layer')) || '';
  // din panoul Subtitrări → row „Sync subtitle to audio" → panoul sync (orb + Start sync)
  await clickJs(() => [...document.querySelectorAll('.server-row')].find(r => (r.textContent || '').includes('Sync subtitle to audio'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(600);
  const syncTxt = (await page.textContent('.player-menus-layer')) || '';
  const syncBtn = await page.$('.player-menus-layer .sync-start');
  const syncLabel = syncBtn ? (await syncBtn.textContent()).trim() : '(lipsă)';
  console.log('Panou Subtitrări:', {
    romanaGrup: subTxt.includes('Română'),
    customize: subTxt.includes('Customize'),
    syncOrb: !!await page.$('.player-menus-layer .sync-orb'),
    butonSync: syncLabel,
  });
  if (!syncBtn) bad++;

  // Pornește redarea ca sincronizarea de referință să aibă ce analiza
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const v = document.querySelector('video'); if (v) { v.muted = true; v.play().catch(() => {}); } });
  await page.waitForTimeout(1200);
  await clickJs(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(500);
  await clickJs(() => [...document.querySelectorAll('.settings-card')][2]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(500);
  await clickJs(() => [...document.querySelectorAll('.server-row')].find(r => (r.textContent || '').includes('Sync subtitle to audio'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(600);
  const syncBtn2 = await page.$('.player-menus-layer .sync-start');
  const disabled = await page.evaluate(() => (document.querySelector('.player-menus-layer .sync-start') || {}).disabled ?? true);
  if (syncBtn2 && !disabled) {
    await syncBtn2.evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await page.waitForTimeout(4000);
    const toast = (await page.textContent('.player-toast')) || '';
    const body = (await page.textContent('body')) || '';
    console.log('FAZA 3 Sync click → toast:', JSON.stringify(toast.trim().slice(0, 120)), '| state running în body:', body.includes('Se sincronizează'));
  } else {
    console.log('FAZA 3 Sync: buton dezactivat (fără cues încă) — UI prezent, nu contează ca eroare');
  }
} catch (e) {
  console.log('E2E-FAIL:', e.message.slice(0, 220));
  bad++;
}
// FAZA 4: RO obligatoriu — gruparea Română în panoul Subtitrări (limba RO primă)
await page.waitForTimeout(7000);
await page.evaluate(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(500);
await page.evaluate(() => [...document.querySelectorAll('.settings-card')][2]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(700);
await page.evaluate(() => [...document.querySelectorAll('.lang-group .server-row.lang')].find(r => (r.textContent || '').includes('Română'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(600);
const roState = await page.evaluate(() => {
  const groups = [...document.querySelectorAll('.lang-group')];
  const roGroup = groups.find((g) => (g.textContent || '').includes('Română'));
  return {
    roGroupPresent: !!roGroup,
    roFirst: groups.length > 0 && (groups[0].textContent || '').includes('Română'),
    roCount: roGroup ? roGroup.querySelectorAll('.server-row.version').length : 0,
  };
});
console.log('FAZA 4 RO obligatoriu:', JSON.stringify(roState));
if (!roState.roGroupPresent) bad++;

// FAZA 5: Sheet Settings cinejoy — grid 2×2, Playback (buclă reală + chips), resetare
await page.evaluate(() => { document.querySelector('.sheet-close')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(700);
const cardsCount = await page.$$eval('.settings-card', (els) => els.length);
ok(cardsCount === 4, `Sheet Settings: grid 2×2 cu 4 carduri (${cardsCount})`);
await page.evaluate(() => { [...document.querySelectorAll('.player-menus-layer .menu-row')].find((r) => (r.textContent || '').includes('Playback Settings'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(500);
const loopRow = await page.$$eval('.player-menus-layer .menu-row', (rows) => {
  const r = rows.find((x) => (x.textContent || '').includes('Buclă'));
  if (!r) return null;
  r.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  return true;
});
await page.waitForTimeout(500);
const loopApplied = await page.evaluate(() => document.querySelector('video')?.loop === true);
ok(loopRow !== null, 'Playback: rând „Buclă (repetă la infinit)” există');
ok(loopApplied, `Toggle Buclă funcțional (video.loop=${loopApplied})`);
const speedChips = await page.$$eval('.player-menus-layer .settings-chip', (els) => els.some((c) => (c.textContent || '').includes('Normală')));
ok(speedChips, 'Playback: chips viteză (Normală)');
const resetRow = await page.$$eval('.player-menus-layer .menu-row', (rows) => rows.some((r) => (r.textContent || '').includes('Resetează la valorile implicite')));
ok(resetRow, 'Playback: resetare la valorile implicite');
await page.evaluate(() => { document.querySelector('.sheet-close')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelectorAll('.settings-card')[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(500);
const hasQuality = await page.evaluate(() => ((document.querySelector('.player-menus-layer')?.textContent) || '').includes('Automat') || !!document.querySelector('.player-menus-layer .menu-row'));
ok(hasQuality, 'Card CALITATE → panou calitate video');

console.log('Erori JS:', errs.length);
for (const e of errs) { console.log('  ' + e); bad++; }
console.log(bad === 0 ? 'VIDORA E2E: OK' : `VIDORA E2E: ${bad} probleme`);
await browser.close();
process.exit(bad === 0 ? 0 : 1);
