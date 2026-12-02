/**
 * Teste Nightflix (§9.32): sursa VidFast adăugată FĂRĂ să altereze contractul
 * absolut din servers.ts (sursele existente, URL-urile lor, ordinea implicită,
 * failover-ul celor 8 rămân neatinse) + pattern-urile URL VidFast din Nightflix.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  SERVER_SOURCES,
  EMBED_IDS,
  ALL_SOURCE_IDS,
  isKnownSource,
  isEmbedSource,
  validateEmbedOrder,
  buildEmbedUrl,
  nextEmbedAfter,
} from "../src/lib/servers";

test("vidfast: URL film identic cu pattern-ul Nightflix (/movie/{id}?autoPlay=true)", () => {
  assert.equal(buildEmbedUrl("vidfast", "movie", "27205"), "https://vidfast.vc/movie/27205?autoPlay=true");
});

test("vidfast: URL serial (/tv/{id}/{sezon}/{episod})", () => {
  assert.equal(buildEmbedUrl("vidfast", "tv", "1396", "1", "1"), "https://vidfast.vc/tv/1396/1/1");
  assert.equal(buildEmbedUrl("vidfast", "tv", "1396", "2", "7"), "https://vidfast.vc/tv/1396/2/7");
});

test("vidfast: este sursă embed validă și apare o singură dată în registry", () => {
  assert.equal(isEmbedSource("vidfast"), true);
  assert.equal(ALL_SOURCE_IDS.filter((id) => id === "vidfast").length, 1);
  assert.equal(isKnownSource("vidfast"), true);
});

test("vidfast: startAt (resume) doar peste 10s, pe movie și tv", () => {
  assert.equal(buildEmbedUrl("vidfast", "movie", "27205", "1", "1", 720), "https://vidfast.vc/movie/27205?autoPlay=true&startAt=720");
  assert.equal(buildEmbedUrl("vidfast", "tv", "1396", "2", "7", 600), "https://vidfast.vc/tv/1396/2/7?startAt=600");
  // sub prag → fără parametru
  assert.equal(buildEmbedUrl("vidfast", "movie", "27205", "1", "1", 5), "https://vidfast.vc/movie/27205?autoPlay=true");
  assert.equal(buildEmbedUrl("vidfast", "movie", "27205", "1", "1", 0), "https://vidfast.vc/movie/27205?autoPlay=true");
});

test("CONTRACT: celelalte surse IGNORĂ progresul (URL-urile rămân identice)", () => {
  assert.equal(buildEmbedUrl("vidsrc", "movie", "27205", "1", "1", 720), "https://vidsrc.net/embed/movie/27205");
  assert.equal(buildEmbedUrl("autoembed", "tv", "1396", "1", "1", 720), "https://player.autoembed.cc/embed/tv/1396/1/1");
});

test("CONTRACT: cele 8 surse embed originale + ordinea lor rămân INTACTE", () => {
  assert.deepEqual(EMBED_IDS, ["vidsrc", "autoembed", "vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"]);
  assert.deepEqual(
    SERVER_SOURCES.map((s) => s.id),
    ["vidsrc", "autoembed", "vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"]
  );
  // URL-urile originale rămân identice (eșantion)
  assert.equal(buildEmbedUrl("vidsrc", "movie", "27205"), "https://vidsrc.net/embed/movie/27205");
  assert.equal(buildEmbedUrl("autoembed", "movie", "27205"), "https://player.autoembed.cc/embed/movie/27205");
  assert.equal(buildEmbedUrl("vidy", "movie", "27205"), "https://www.vidy.st/movie/27205?autoplay=true");
  assert.equal(buildEmbedUrl("viduki", "tv", "1396", "1", "2"), "https://www.viduki.net/1/tv/1396/1/2");
});

test("CONTRACT: failover-ul celor 8 nu include vidfast", () => {
  const next = nextEmbedAfter("vidsrc", new Set(["autoembed"]));
  assert.equal(next, "vidy"); // rămâne în grupul celor 8
  assert.equal(nextEmbedAfter("vidfast", new Set()), "vidsrc"); // vidfast cade înapoi în grupul standard
});

test("CONTRACT: ordinea salvată de utilizator (8 sau 9 intrări) rămâne validă", () => {
  assert.equal(validateEmbedOrder(["vidsrc", "autoembed", "vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"]), true);
  assert.equal(validateEmbedOrder(["vidking", "vidsrc", "autoembed", "vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"]), true);
});
