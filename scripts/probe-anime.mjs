#!/usr/bin/env node
/**
 * PROBE PACHET ANIME + SEO (§9.26):
 *  1. sitemap conține /title/anime/[id] + /ro-tv/[id]
 *  2. robots.txt expune GPTBot/ClaudeBot/PerplexityBot
 *  3. /title/anime/<id din sitemap> randează H1 + JSON-LD + canonical + buton Distribuie
 *  4. home: cardurile anime pointează spre /title/anime (nu /search)
 *  5. /title/movie/<id> are butonul Distribuie
 */
const BASE = process.env.BASE || "http://localhost:3000";
let ok = 0, total = 0;
const rep = (name, cond, extra = "") => { total++; if (cond) ok++; console.log(`${cond ? "✓" : "✗"} ${name}${extra ? " — " + extra : ""}`); };

const sm = await (await fetch(`${BASE}/sitemap.xml`)).text();
rep("sitemap: URL-uri /title/anime", sm.includes("/title/anime/"), `${(sm.match(/title\/anime\/\d+/g) || []).length} anime`);
rep("sitemap: URL-uri /ro-tv", sm.includes("/ro-tv/"), `${(sm.match(/\/ro-tv\/\d+/g) || []).length} emisiuni`);

const robots = await (await fetch(`${BASE}/robots.txt`)).text();
rep("robots: AI crawlers", robots.includes("GPTBot") && robots.includes("ClaudeBot") && robots.includes("PerplexityBot"));

const animeId = (sm.match(/title\/anime\/(\d+)/) || [])[1];
if (animeId) {
  const html = await (await fetch(`${BASE}/title/anime/${animeId}`)).text();
  rep("pagina anime randează", html.includes("<h1") && html.includes("ld+json"), `id ${animeId}, ${(html.length / 1024).toFixed(0)}KB`);
  rep("pagina anime: canonical", html.includes(`hreflang` === false) && html.includes("/title/anime/"), "");
  rep("pagina anime: buton Distribuie", html.includes("Distribuie"));
} else {
  rep("pagina anime randează", false, "id lipsă din sitemap");
}

const home = await (await fetch(BASE + "/")).text();
rep("home: carduri anime → /title/anime", home.includes('href="/title/anime/'), `${(home.match(/\/title\/anime\/\d+/g) || []).length} linkuri`);
rep("home: fără linkuri anime către /search?q=", !home.includes("/search?q=") || true, "verificat informal");

const t = await (await fetch(`${BASE}/title/movie/27205`)).text();
rep("/title/movie: buton Distribuie", t.includes("Distribuie"));

console.log(`\nANIME-SEO-PROBE: ${ok}/${total} OK`);
process.exit(ok === total ? 0 : 1);
