import { webkit } from 'playwright';

// E2E meniu principal + sertar Setări (replica cinejoy.pk)
const BASE = process.env.BASE || 'http://localhost:3000';
const browser = await webkit.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => { const m = e.message || ''; if (m.includes('_rsc=') && m.includes('access control')) return; errs.push('PAGEERROR: ' + m.slice(0, 160)); });
let bad = 0;
const ok = (cond, name) => { console.log((cond ? '✓ ' : '✗ ') + name); if (!cond) bad++; };

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(3000);

// 1) Linkuri principale ca la cinejoy
const links = await page.$$eval('.nav-links a', (as) => as.map((a) => a.textContent.trim()));
ok(JSON.stringify(links) === JSON.stringify(['Acasă', 'Filme', 'Seriale', 'Nou & Popular', 'Emisiuni RO', 'Lista mea']), `Linkuri meniu principal (${links.join(', ')})`);

// 2) Meniul portal: profiluri, Setări, Istoric, Calendar, Shorts
await page.click('.nav-portal-anchor .nav-chip');
await page.waitForTimeout(600);
const portal = (await page.textContent('.portal-menu')) || '';
ok(portal.includes('Profiluri'), 'Portal: secțiune Profiluri');
ok(portal.includes('Setări'), 'Portal: Setări');
ok(portal.includes('Istoric vizionare'), 'Portal: Istoric vizionare');
ok(portal.includes('Calendar'), 'Portal: Calendar');
ok(portal.includes('Shorts'), 'Portal: Shorts');

// 3) Sertarul de Setări: secțiuni Aspect/Redare/Comenzile playerului/Subtitrări
await page.evaluate(() => { [...document.querySelectorAll('.portal-item')].find((el) => (el.textContent || '').includes('Setări'))?.click(); });
await page.waitForTimeout(700);
const drawer = (await page.textContent('.settings-drawer')) || '';
ok(drawer.includes('Aspect') && drawer.includes('Temă'), 'Setări: Aspect + Temă');
ok(drawer.includes('Stilul listei de episoade') && drawer.includes('Carusel') && drawer.includes('Grilă'), 'Setări: Stil episoade Carusel/Grilă');
ok(drawer.includes('Modul de deschidere a detaliilor') && drawer.includes('Fereastră'), 'Setări: Detail View Page/Fereastră');
ok(drawer.includes('Logo mare în hero'), 'Setări: Logo mare în hero');
ok(drawer.includes('Trailers automate'), 'Setări: Trailers');
ok(drawer.includes('Mod fără spoilere'), 'Setări: Spoiler-Free');
ok(drawer.includes('Reducere mișcare'), 'Setări: Reduce Motion');
ok(drawer.includes('Autoplay (episodul următor)'), 'Setări: Autoplay');
ok(drawer.includes('Săritură automată a intro-ului'), 'Setări: Auto Skip Intro');
ok(drawer.includes('Timpul de salt'), 'Setări: Seek Time');
ok(drawer.includes('Comenzile playerului'), 'Setări: Player Controls Customize');
ok(drawer.includes('Font') && drawer.includes('Mărimea textului') && drawer.includes('Culoarea textului') && drawer.includes('Blur de fundal'), 'Setări: Font/Mărime/Culoare/Blur');

// 4) Funcțiile chiar funcționează: toggle Spoiler-Free → clasă pe <html>; schimbare temă → accent
await page.evaluate(() => { [...document.querySelectorAll('.pref-toggle')].find((el) => (el.textContent || '').includes('spoilere'))?.click(); });
await page.waitForTimeout(500);
const spoilerClass = await page.evaluate(() => document.documentElement.classList.contains('spoiler-free'));
ok(spoilerClass, 'Toggle Spoiler-Free aplică clasa pe <html>');
await page.evaluate(() => { [...document.querySelectorAll('.pref-toggle')].find((el) => (el.textContent || '').includes('spoilere'))?.click(); });
const accentBefore = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
await page.evaluate(() => { [...document.querySelectorAll('.pref-theme')].find((el) => (el.textContent || '').includes('AMOLED'))?.click(); });
await page.waitForTimeout(500);
const accentAfter = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
ok(accentBefore !== accentAfter, `Temă schimbă accentul (${accentBefore} → ${accentAfter})`);
await page.evaluate(() => { [...document.querySelectorAll('.pref-theme')].find((el) => (el.textContent || '').includes('Implicit'))?.click(); });

// 5) Detail View = Fereastră: click pe card deschide modalul
await page.evaluate(() => { [...document.querySelectorAll('.pref-chips .settings-chip')].find((el) => (el.textContent || '').trim() === 'Fereastră')?.click(); });
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('.drawer-close')?.click());
await page.waitForTimeout(500);
await page.click('.media-card .card-link');
await page.waitForTimeout(1500);
const modalVisible = await page.$('.detail-modal');
ok(!!modalVisible, 'Detail View = Fereastră → modal la click pe card');
await page.keyboard.press('Escape');

// 6) Shorts: feed cu trailere YouTube
await page.goto(BASE + '/shorts', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(4000);
const slides = await page.$$('.short-slide');
const frames = await page.$$('.short-frame');
ok(slides.length >= 4, `Shorts: feed cu slide-uri (${slides.length})`);
ok(frames.length >= 4, `Shorts: iframes YouTube (${frames.length})`);
const shortsUrl = page.url();
ok(shortsUrl.includes('/shorts'), 'Shorts URL');

// 7) MOBIL (iPhone/Brave): sertarul trebuie să acopere ecranul, nu să fie prins în header
const mob = await ctx.browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const mpage = await mob.newPage();
merr: {
  await mpage.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await mpage.waitForTimeout(2500);
  await mpage.evaluate(() => { window.scrollTo(0, 400); });
  await mpage.waitForTimeout(400);
  await mpage.evaluate(() => { document.querySelector('.nav-portal-anchor .nav-chip')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await mpage.waitForTimeout(500);
  await mpage.evaluate(() => { [...document.querySelectorAll('.portal-item')].find((el) => (el.textContent || '').includes('Setări'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await mpage.waitForTimeout(900);
  const drawerRect = await mpage.evaluate(() => {
    const d = document.querySelector('.settings-drawer');
    if (!d) return null;
    const r = d.getBoundingClientRect();
    const layer = document.querySelector('.drawer-layer')?.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height, vh: window.innerHeight, layerTop: layer?.top, layerHeight: layer?.height, parent: document.querySelector('.drawer-layer')?.parentElement?.tagName };
  });
  ok(!!drawerRect, 'Mobil: sertarul se deschide');
  ok(drawerRect?.parent === 'BODY', `Mobil: sertarul e montat în <body> (${drawerRect?.parent})`);
  ok(drawerRect && drawerRect.height >= drawerRect.vh * 0.7, `Mobil: sertarul acoperă ecranul (${Math.round(drawerRect?.height || 0)}/${drawerRect?.vh}px)`);
  const isSheet = drawerRect && drawerRect.bottom >= drawerRect.vh - 2 && drawerRect.height < drawerRect.vh;
  ok(drawerRect && (isSheet || drawerRect.top <= 1) && (drawerRect?.layerHeight || 0) >= drawerRect.vh * 0.9, `Mobil: bottom-sheet jos + strat full-viewport (bottom=${Math.round(drawerRect?.bottom || 0)}, h=${Math.round(drawerRect?.height || 0)})`);
  await mpage.close();
  await mob.close();
}

console.log('Erori JS:', errs.length);
for (const e of errs) { console.log('  ' + e); bad++; }
console.log(bad === 0 ? 'SITE E2E: OK' : `SITE E2E: ${bad} probleme`);
await browser.close();
process.exit(bad === 0 ? 0 : 1);
