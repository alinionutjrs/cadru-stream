#!/usr/bin/env node
/**
 * PROBE TRAILER-PREVIEW + SPLASH „Cine se uită?" (§9.28):
 *  1. idle                          → 0 cereri /videos (fără trailer fără intenție)
 *  2. hover ținut 2.5s pe card      → iframe YouTube montat (dwell 1.5s + fetch)
 *  3. mouse leave                   → iframe demontat (playback oprit)
 *  4. un singur profil (implicit)   → splash-ul NU apare (zero fricțiune)
 *  5. 2 profiluri, fără alegere     → splash „Cine se uită?" vizibil
 *  6. click pe profilul 2           → splash dispar + profilul devine activ
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:3000';
let ok = 0, total = 0;
const rep = (name, cond, extra = '') => { total++; if (cond) ok++; console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); };

const b = await chromium.launch();

// --- Trailer preview ---
{
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  let videoFetches = 0;
  let lastTrailerCount = -1;
  p.on('response', async (r) => {
    if (r.url().includes('/videos?')) {
      videoFetches++;
      try { const j = await r.json(); lastTrailerCount = (j.results || []).filter(v => /youtube/i.test(v.site || '') && v.type === 'Trailer').length; } catch {}
    }
  });

  await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(2500);
  rep('idle: 0 cereri trailer', videoFetches === 0, `${videoFetches} cereri`);

  // card determinist: Shawshank (TMDB 278 — rândul „Cele mai apreciate", trailer garantat)
  // cu fallback pe 238/155/240 dacă primul lipsește din listă
  let hasIframe = false, usedId = '';
  for (const movieId of ['278', '238', '155', '240']) {
    const link = p.locator(`.media-card .card-link[href="/watch/movie/${movieId}"]`).first();
    if ((await link.count()) === 0) continue;
    await link.hover();
    await p.waitForTimeout(2700); // dwell 1.5s + fetch + mount
    hasIframe = await p.evaluate(() => !!document.querySelector('.card-trailer iframe'));
    usedId = movieId;
    if (hasIframe) break;
    await p.mouse.move(720, 30); // pe nav — leaves
    await p.waitForTimeout(600);
  }
  rep('hover 2.5s → iframe YouTube', hasIframe, `movie ${usedId || 'niciunul găsit'}, ${videoFetches} fetch`);

  await p.mouse.move(720, 30);
  await p.waitForTimeout(600);
  const gone = await p.evaluate(() => !document.querySelector('.card-trailer iframe'));
  rep('leave → iframe demontat', gone);
  await p.close();
}

// --- Splash „Cine se uită?" ---
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2500);
  const noSplash = await p.evaluate(() => !document.querySelector('.profile-splash'));
  rep('1 profil: splash NU apare', noSplash);
  await ctx.close();

  const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx2.addInitScript(() => {
    localStorage.setItem('cadru.profiles.v1', JSON.stringify({
      active: 'default',
      profiles: [{ id: 'default', name: 'Andrei' }, { id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', name: 'Copii' }],
    }));
  });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p2.waitForTimeout(2000);
  const splash = await p2.evaluate(() => ({
    visible: !!document.querySelector('.profile-splash'),
    text: document.querySelector('.profile-splash h1')?.textContent || '',
    avatars: document.querySelectorAll('.splash-avatar').length,
  }));
  rep('2 profiluri: splash „Cine se uită?"', splash.visible && splash.text.includes('Cine se uită') && splash.avatars === 2, `${splash.avatars} avataruri`);

  await p2.evaluate(() => [...document.querySelectorAll('.splash-avatar')][1].click());
  await p2.waitForTimeout(700);
  const after = await p2.evaluate(() => ({
    gone: !document.querySelector('.profile-splash'),
    active: (JSON.parse(localStorage.getItem('cadru.profiles.v1') || '{}').active) || '?',
  }));
  rep('click profil → splash dispar + activ setat', after.gone && after.active === 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', `activ=${after.active}`);
  await ctx2.close();
}

await b.close();
console.log(`\nPREVIEW-PROBE: ${ok}/${total} OK`);
process.exit(ok === total ? 0 : 1);
