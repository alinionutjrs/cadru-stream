import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Testele rulează pe sursă TS prin --experimental-strip-types.
import {
  SERVER_SOURCES, EMBED_IDS, ALL_SOURCE_IDS, isKnownSource, isEmbedSource,
  isCinejoySource, validateEmbedOrder, buildEmbedUrl, nextEmbedAfter,
  presentServer, DEFAULT_EMBED_ORDER,
} from "../src/lib/servers.ts";

test("toate cele 8 servere existente sunt prezente, în ordinea originală", () => {
  assert.deepEqual(EMBED_IDS, ["vidsrc", "autoembed", "vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"]);
  assert.equal(SERVER_SOURCES.length, 8);
  assert.equal(SERVER_SOURCES[0].id, "vidsrc");
  assert.equal(SERVER_SOURCES[0].group, "existing");
  assert.equal(SERVER_SOURCES[2].group, "cinejoymovies");
});

test("sursele native și legacy rămân valide", () => {
  assert.ok(isKnownSource("wing"));
  assert.ok(isKnownSource("direct"));
  assert.ok(isKnownSource("vidking"));
  assert.ok(!isKnownSource("server-nou-inventat"));
});

test("URL-urile embed sunt identice cu deploymentul original", () => {
  assert.equal(buildEmbedUrl("vidsrc", "movie", "1368337"), "https://vidsrc.net/embed/movie/1368337");
  assert.equal(buildEmbedUrl("vidsrc", "tv", "1396", "2", "5"), "https://vidsrc.net/embed/tv?" + new URLSearchParams({ tmdb: "1396", season: "2", episode: "5" }));
  assert.equal(buildEmbedUrl("autoembed", "tv", "1396", "1", "3"), "https://player.autoembed.cc/embed/tv/1396/1/3");
  assert.equal(buildEmbedUrl("vidy", "movie", "550"), "https://www.vidy.st/movie/550?autoplay=true");
  assert.equal(buildEmbedUrl("moviesapi", "movie", "550"), "https://moviesapi.to/movie/550");
  assert.equal(buildEmbedUrl("embedwave", "movie", "550"), "https://embedwave.cc/embed/movie/550");
  assert.equal(buildEmbedUrl("vidcore", "movie", "550"), "https://vidcore.org/embed/movie/550?autoplay=true");
  assert.equal(buildEmbedUrl("vidrift", "movie", "550"), "https://embed.vidrift.net/embed/movie/550");
  assert.equal(buildEmbedUrl("viduki", "movie", "550"), "https://www.viduki.net/1/movie/550");
  assert.equal(buildEmbedUrl("vidking", "movie", "550"), "https://vidking.net/embed/movie/550");
});

test("validarea ID-urilor respinge intrări false (sezonul 0 = speciale, permis ca în original)", () => {
  assert.equal(buildEmbedUrl("vidsrc", "movie", "0"), undefined);
  // sezonul 0 (episoade speciale) era acceptat în constructorul original:
  assert.ok(buildEmbedUrl("vidsrc", "tv", "1396", "0", "1"));
  assert.equal(buildEmbedUrl("vidsrc", "tv", "1396", "1", "0"), undefined); // episod 0 invalid
  assert.equal(buildEmbedUrl("vidsrc", "tv", "1396", "x", "1"), undefined);
  assert.equal(buildEmbedUrl("vidsrc", "season", "1396"), undefined);
  assert.equal(buildEmbedUrl("hack", "movie", "123"), undefined);
});

test("validateEmbedOrder acceptă 8 sau 9 intrări unice (vidking opțional)", () => {
  assert.ok(validateEmbedOrder([...EMBED_IDS]));
  assert.ok(validateEmbedOrder(["vidking", ...EMBED_IDS]));
  assert.ok(!validateEmbedOrder([...EMBED_IDS].reverse().slice(1)));
  assert.ok(!validateEmbedOrder([..."abcdefghij"]));
});

test("failover rămâne în cadrul grupului cinejoy", () => {
  const failed = new Set(["vidy"]);
  assert.equal(nextEmbedAfter("vidy", failed), "moviesapi");
  const allCinejoyFailed = new Set(["vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"]);
  assert.equal(nextEmbedAfter("vidy", allCinejoyFailed), null);
  // vidsrc (grupul existing) nu sare în grupul cinejoy
  assert.equal(nextEmbedAfter("vidsrc", new Set(["vidsrc"])), "autoembed");
});

test("aliasurile sunt stabile, separate de ID-uri și reversibile", () => {
  assert.equal(presentServer("vidsrc").alias, "Orion");
  assert.equal(presentServer("vidsrc").realName, "VidSrc");
  assert.equal(presentServer("autoembed").alias, "Atlas");
  assert.equal(presentServer("vidy").alias, "Vega");
  assert.equal(presentServer("moviesapi").alias, "Lyra");
  assert.equal(presentServer("embedwave").alias, "Apollo");
  assert.equal(presentServer("vidcore").alias, "Sirius");
  assert.equal(presentServer("vidrift").alias, "Phoenix");
  assert.equal(presentServer("viduki").alias, "Nova");
  assert.equal(presentServer("wing").alias, "Wing");
  // numărul de variante vine din structura reală: 1 per furnizor
  assert.equal(presentServer("vidsrc").variants.length, 1);
  assert.equal(presentServer("wing").variants.length, 4); // nebula, lisbon, athens, solara
  assert.equal(presentServer("vidsrc").variants[0], "vidsrc");
  // prezentarea are exact câmpurile contractuale (alias, realName, variants)
  assert.deepEqual(Object.keys(presentServer("vidsrc")).sort(), ["alias", "realName", "variants"]);
});

test("ordinul implicit de failover nu a fost schimbat", () => {
  assert.deepEqual(DEFAULT_EMBED_ORDER, EMBED_IDS);
});

test("compatibilitate sursă de date: fișierul registry nu conține URL-uri modificate", () => {
  const source = readFileSync(new URL("../src/lib/servers.ts", import.meta.url), "utf8");
  for (const url of [
    "https://vidsrc.net/embed/", "https://player.autoembed.cc/embed/",
    "https://www.vidy.st/", "https://moviesapi.to/", "https://embedwave.cc/embed/",
    "https://vidcore.org/embed/", "https://embed.vidrift.net/embed/",
    "https://www.viduki.net/1/",
  ]) {
    assert.ok(source.includes(url), `URL-ul ${url} lipsește din registry!`);
  }
});
