import { chromium } from 'playwright';

// Verifică FUNCȚIONALITATEA reală a fiecărei setări: comută și măsoară efectul observabil.
const BASE = process.env.BASE || 'http://localhost:3000';
const results = [];
const rep = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };
const store = (page, expr) => page.evaluate(expr);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => { if (!/access control|\/api\/proxy\//.test(e.message)) errors.push(e.message); });

// Reset curat
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await store(page, () => localStorage.clear());

// helper: deschide sertarul din pilulă
const openDrawer = async () => {
  // polling până la hidratare: click-urile pre-React nu deschid portalul (cursă de timing)
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => document.querySelector('.nav-portal-anchor .nav-chip')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await page.waitForTimeout(400);
    if (await page.evaluate(() => !!document.querySelector('.portal-menu'))) break;
  }
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => [...document.querySelectorAll('.portal-item')].find((i) => (i.textContent || '').includes('Setări'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await page.waitForTimeout(400);
    if (await page.evaluate(() => !!document.querySelector('.settings-drawer'))) break;
  }
};
const closeDrawer = async () => {
  await page.evaluate(() => document.querySelector('.drawer-close')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(400);
};
const toggleByLabel = async (label) => {
  await page.evaluate((l) => [...document.querySelectorAll('.pref-toggle')].find((t) => (t.textContent || '').includes(l))?.dispatchEvent(new MouseEvent('click', { bubbles: true })), label);
  await page.waitForTimeout(350);
};

// ---------- 1. TEMA schimbă fundalul site-ului ----------
await openDrawer();
await page.evaluate(() => [...document.querySelectorAll('.pref-theme')].find((t) => (t.textContent || '').includes('AMOLED'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(400);
const bgAmoled = await store(page, () => getComputedStyle(document.body).backgroundColor + '|' + document.documentElement.style.getPropertyValue('--cj-bg'));
rep('Temă AMOLED: fundalul devine #000', bgAmoled.includes('rgb(0, 0, 0)') && bgAmoled.includes('#000000'), bgAmoled);
await page.evaluate(() => [...document.querySelectorAll('.pref-theme')].find((t) => (t.textContent || '').includes('Turcoaz'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(400);
const accentTeal = await store(page, () => document.documentElement.style.getPropertyValue('--cj-accent'));
rep('Temă Turcoaz: accentul global se schimbă', /71ddd0/i.test(accentTeal), accentTeal);

// ---------- 2. ACCENT personalizat ----------
await page.evaluate(() => document.querySelector('.pref-accent-btn')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(350);
const accentInput = await page.$('.pref-accent-input');
if (accentInput) {
  await accentInput.evaluate((el) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, '#ff8800'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  const acc = await store(page, () => document.documentElement.style.getPropertyValue('--cj-accent'));
  rep('Accent personalizat #ff8800 ajunge în variabila globală', /ff8800/i.test(acc), acc);
  // revino la temă curată
  await page.evaluate(() => [...document.querySelectorAll('.pref-theme')].find((t) => (t.textContent || '').includes('Implicit'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(300);
  const acc2 = await store(page, () => document.documentElement.style.getPropertyValue('--cj-accent'));
  rep('Revenire la Implicit: accent verde #95FF50', /95ff50/i.test(acc2), acc2);
} else rep('Accent personalizat: input prezent', false, 'lipsă');
await closeDrawer();

// ---------- 3. REDUCE MOTION omoară tranzițiile ----------
await toggleTest(page, openDrawer, closeDrawer, toggleByLabel, 'Reduce Motion', rep, store);

// ---------- 4. IMAGE LOGOS: titlurile rămân mereu vizibile (fix bug #nume-invizibile) ----------
await page.goto(BASE + '/search?q=break', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
const titleDisplayOn = await store(page, () => { const t = document.querySelector('.card-title'); return t ? getComputedStyle(t).display : 'missing'; });
rep('Logouri ON: titlurile RĂMÂN vizibile (bug fix)', titleDisplayOn !== 'none', titleDisplayOn);
await openDrawer();
await toggleByLabel('Logo mare în hero');
await closeDrawer();
await page.goto(BASE + '/search?q=break', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
const titleDisplayOff = await store(page, () => { const t = document.querySelector('.card-title'); return t ? getComputedStyle(t).display : 'missing'; });
rep('Logouri OFF: titlurile vizibile', titleDisplayOff !== 'none', titleDisplayOff);
await openDrawer();
await toggleByLabel('Logo mare în hero'); // repornește
await closeDrawer();

// ---------- 5. DETAIL VIEW TYPE: Fereastră deschide modalul ----------
await page.goto(BASE + '/search?q=break', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.evaluate(() => document.querySelector('.media-card .card-link')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
await page.waitForTimeout(400);
rep('Detail „Pagină": navighează (fără modal)', !(await page.$('.detail-modal')) && page.url().includes('/watch/'));
await page.goto(BASE + '/search?q=break', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);
await openDrawer();
const chips = await page.$$('.pref-chips .settings-chip');
await page.evaluate(() => { [...document.querySelectorAll('.pref-chips')].forEach((g) => { [...g.querySelectorAll('.settings-chip')].forEach((c) => { if ((c.textContent || '').includes('Fereastră')) c.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); }); });
await page.waitForTimeout(350);
await closeDrawer();
await page.goto(BASE + '/search?q=break', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.evaluate(() => document.querySelector('.media-card .card-link')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
await page.waitForTimeout(700);
rep('Detail „Fereastră": modalul se deschide peste catalog', (await page.$('.detail-modal')) !== null);

// ---------- 6. SEEK TIME: chip-ul 30 s ajunge în butoanele playerului ----------
await page.goto(BASE + '/watch/tv/1396?s=1&e=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('video', { timeout: 30000 }).catch(() => null);
await page.waitForTimeout(3500);
const rewindLabelBefore = await store(page, () => document.querySelector('[aria-label^="Înapoi"]')?.getAttribute('aria-label') || '');
rep('Timpul de salt implicit: 10 s', rewindLabelBefore.includes('10'), rewindLabelBefore);
await page.evaluate(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(500);
await page.evaluate(() => { [...document.querySelectorAll('.player-menu .menu-row')].find((r) => (r.textContent || '').includes('Playback Settings'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(500);
await page.evaluate(() => { [...document.querySelectorAll('.settings-chip')].find((c) => (c.textContent || '').includes('30'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('.sheet-close')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(400);
const rewindLabelAfter = await store(page, () => document.querySelector('[aria-label^="Înapoi"]')?.getAttribute('aria-label') || '');
rep('Chip 30 s: butoanele de salt se actualizează', rewindLabelAfter.includes('30'), rewindLabelAfter);

// ---------- 7. COMENZILE PLAYERULUI: ascunderea butoanelor ----------
await openDrawer();
const controlsSection = await store(page, () => !!document.querySelector('.pref-controls'));
const pipOn = await store(page, () => [...document.querySelectorAll('.pref-control')].some((c) => (c.textContent || '').toLowerCase().includes('picture-in-picture')));
if (controlsSection && pipOn) {
  await page.evaluate(() => [...document.querySelectorAll('.pref-control')].find((c) => (c.textContent || '').toLowerCase().includes('picture-in-picture'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(350);
  await closeDrawer();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const pipGone = await store(page, () => ![...document.querySelectorAll('button.ctrl')].some((b) => (b.getAttribute('aria-label') || '').includes('Picture')));
  rep('Comenzi player: Picture-in-Picture dispare din bară', pipGone);
  await openDrawer();
  await page.evaluate(() => [...document.querySelectorAll('.pref-control')].find((c) => (c.textContent || '').toLowerCase().includes('picture-in-picture'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await closeDrawer();
} else rep('Comenzile playerului: secțiune + buton PiP prezente', false);

// ---------- 8. SUBTITRĂRI: stilul se aplică live (200%, galben) ----------
await page.evaluate(() => document.querySelector('button.ctrl[aria-label="Setări"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(400);
await page.evaluate(() => [...document.querySelectorAll('.settings-card')][2]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(500);
await page.evaluate(() => document.querySelector('.player-menu-action')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(500);
await page.evaluate(() => { [...document.querySelectorAll('.player-menu .menu-row')].find((r) => (r.textContent || '').trim().startsWith('200%'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
await page.waitForTimeout(400);
const sizeApplied = await store(page, () => {
  const row = [...document.querySelectorAll('.player-menu .menu-row')].find((r) => (r.textContent || '').trim().startsWith('200%'));
  const raw = localStorage.getItem('cadru.profile.default.cadru-next.player-settings') || localStorage.getItem('cadru-next.player-settings') || '{}';
  const prefs = JSON.parse(raw);
  const cue = document.querySelector('.subtitle-overlay-cue');
  return { active: row ? row.className.includes('active') : false, size: Number(prefs.captionSize || 0), cueSize: cue ? getComputedStyle(cue).fontSize : null };
});
rep('Subtitrări: 200% activ + salvat per-profil', sizeApplied.active && sizeApplied.size === 200, JSON.stringify(sizeApplied));

// ---------- 9. Sursa preferată + previewAutoplay + autoRoSubtitles persistă și sunt citite ----------
const prefs = await store(page, () => JSON.parse(localStorage.getItem('cadru-next.preferences') || '{}'));
rep('previewAutoplay salvat în preferințe', typeof prefs.previewAutoplay === 'boolean');
rep('autoRoSubtitles salvat în preferințe', typeof prefs.autoRoSubtitles === 'boolean');
rep('preferredServer salvat în preferințe', typeof prefs.preferredServer === 'string');
rep('autoSkipIntro + tvMode + theme prezente', 'autoSkipIntro' in prefs && 'tvMode' in prefs && 'theme' in prefs);

// ---------- 9b. Tema Netflix: aplicată implicit, accent roșu ----------
await page.evaluate(() => localStorage.setItem('cadru-next.preferences', JSON.stringify({ theme: 'netflix' })));
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
const netflixAccent = await store(page, () => getComputedStyle(document.documentElement).getPropertyValue('--cj-accent').trim());
const netflixAttr = await store(page, () => document.documentElement.dataset.cjTheme || '(lipsă)');
rep('Tema Netflix: aplicată (data-cj-theme + accent #E50914)', netflixAttr === 'netflix' && /#e50914/i.test(netflixAccent), `${netflixAttr} · ${netflixAccent}`);

// ---------- 10. Ieșire din /settings: buton „Închide" vizibil chiar te scoate ----------
await page.goto(BASE + '/settings', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
const exitBtn = await page.$('.settings-exit');
const exitVisible = exitBtn ? await exitBtn.isVisible() : false;
await exitBtn?.evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(1800);
const leftSettings = !page.url().includes('/settings');
rep('Ieșire din setări: buton „Închide" vizibil și funcțional', !!exitBtn && exitVisible && leftSettings, page.url().slice(0, 60));

console.log(`\nErori JS: ${errors.length}`);
errors.slice(0, 3).forEach((e) => console.log('  ' + e.slice(0, 140)));
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} OK`);
await browser.close();
process.exit(passed === results.length && errors.length === 0 ? 0 : 1);

async function toggleTest(page, openDrawer, closeDrawer, toggleByLabel, label, rep, store) {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  const before = await store(page, () => { const el = document.querySelector('.row-title, .brand-word, h2'); return el ? getComputedStyle(el).transitionDuration : ''; });
  await openDrawer();
  await toggleByLabel(label);
  await closeDrawer();
  const after = await store(page, () => { const el = document.querySelector('.row-title, .brand-word, h2'); return el ? getComputedStyle(el).transitionDuration : ''; });
  rep(`${label}: tranzițiile oprite (0s)`, after === '0s', `${before} → ${after}`);
  await openDrawer();
  await toggleByLabel(label); // repornește
  await closeDrawer();
}
