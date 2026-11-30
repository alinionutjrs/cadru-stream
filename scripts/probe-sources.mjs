#!/usr/bin/env node
/**
 * PROBE SURSE & SERVERE & SUBTITRĂRI (audit fullstack):
 *  — resolve nativ (film + serial) → server, stream-uri, captions
 *  — căutare subtitrări RO pentru ambele
 *  — sănătatea resurselor: /api/health
 * Ieșire: numărătoare + nume servere; FAIL dacă un resolve nu returnează flux.
 */
const BASE = process.env.BASE || "http://localhost:3000";

let ok = 0, total = 0;
const rep = (name, cond, extra = "") => {
  total++;
  if (cond) ok++;
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? " — " + extra : ""}`);
};

const get = async (p) => {
  try {
    const r = await fetch(BASE + p, { signal: AbortSignal.timeout(45000) });
    return { status: r.status, json: await r.json() };
  } catch (e) {
    return { status: 0, json: null, err: String(e).slice(0, 80) };
  }
};

// 1) Health
const h = await get("/api/health");
rep("health", h.status === 200 && h.json?.catalog === true, `status ${h.status}`);

// 2) Resolve film (Inception)
const mv = await get("/api/resolve?type=movie&id=27205");
const mvJ = mv.json || {};
rep("resolve film", mv.status === 200 && (mvJ.streams || []).length > 0,
    `server=${mvJ.server || "?"} streams=${(mvJ.streams || []).length} captions=${(mvJ.captions || []).length}`);

// 3) Resolve serial (Breaking Bad S1E1)
const tv = await get("/api/resolve?type=tv&id=1396&s=1&e=1");
const tvJ = tv.json || {};
rep("resolve serial", tv.status === 200 && (tvJ.streams || []).length > 0,
    `server=${tvJ.server || "?"} streams=${(tvJ.streams || []).length} captions=${(tvJ.captions || []).length}`);

// 4) Subtitrări film
const sub1 = await get("/api/subtitles?type=movie&id=27205");
rep("subtitrări film", sub1.status === 200 && (sub1.json?.captions || []).length > 0,
    `ro=${sub1.json?.romanianAvailable ? "DA" : "NU"} total=${(sub1.json?.captions || []).length} providers=${(sub1.json?.providers || []).join(",")}`);

// 5) Subtitrări serial
const sub2 = await get("/api/subtitles?type=tv&id=1396&s=1&e=1");
rep("subtitrări serial", sub2.status === 200 && (sub2.json?.captions || []).length > 0,
    `ro=${sub2.json?.romanianAvailable ? "DA" : "NU"} total=${(sub2.json?.captions || []).length}`);

// 6) Segment proxy semnat refuzat fără semnătură (securitate)
const seg = await fetch(`${BASE}/api/proxy/seg?u=https://example.com/x.ts`, { redirect: "manual" });
rep("proxy fără semnătură → 403", seg.status === 403 || seg.status === 400, `status ${seg.status}`);

// 7) SSRF pe proxy refuzat (host nepermis, chiar semnat e imposibil — ne semnat)
const ssrf = await fetch(`${BASE}/api/proxy/seg?u=${encodeURIComponent("http://169.254.169.254/latest/meta-data")}`, { redirect: "manual" });
rep("SSRF metadata refuzat", ssrf.status !== 200, `status ${ssrf.status}`);

// 8) Rate limit activ (21 cereri subtitrări rapide → a 21-a = 429)
let rl = 200;
for (let i = 0; i < 22; i++) {
  const r = await fetch(`${BASE}/api/subtitles?type=movie&id=${27205 + i}`);
  rl = r.status;
  if (rl === 429) break;
}
rep("rate limit subtitrări (429)", rl === 429, `ultimul status ${rl}`);

console.log(`\nSURSE-PROBE: ${ok}/${total} OK`);
process.exit(ok === total ? 0 : 1);
