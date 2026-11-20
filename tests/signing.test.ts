import { test } from "node:test";
import assert from "node:assert/strict";
import { signProxyUrl, verifyProxyUrl } from "../src/lib/signing.ts";

test("semnătura proxy validă trece verificarea", () => {
  const url = signProxyUrl("https://nebula.bright67.online/hls/abc/master.m3u8", "playlist");
  const params = new URLSearchParams(url.split("?")[1]);
  const verified = verifyProxyUrl("playlist", params.get("u") || "", params.get("exp") || "", params.get("sig") || "");
  assert.ok(verified.ok);
  if (verified.ok) {
    assert.equal(verified.target, "https://nebula.bright67.online/hls/abc/master.m3u8");
    assert.equal(verified.kind, "playlist");
  }
});

test("semnătură modificată este respinsă", () => {
  const url = signProxyUrl("https://subs5.strem.io/file/123", "sub");
  const params = new URLSearchParams(url.split("?")[1]);
  const sig = (params.get("sig") || "").slice(0, -2) + "xx";
  const verified = verifyProxyUrl("sub", params.get("u") || "", params.get("exp") || "", sig);
  assert.ok(!verified.ok);
  if (!verified.ok) assert.equal(verified.reason, "bad-signature");
});

test("expirarea este respinsă", () => {
  const u = Buffer.from("https://example.org/video.m3u8").toString("base64url");
  const verified = verifyProxyUrl("playlist", u, String(Math.floor(Date.now() / 1000) - 10), "a");
  assert.ok(!verified.ok);
  if (!verified.ok) assert.equal(verified.reason, "expired");
});

test("formatul de URL proxy este identic cu contractul original (u, exp, sig)", () => {
  const url = signProxyUrl("https://x.bright67.online/seg.jpg", "seg");
  assert.ok(url.startsWith("/api/proxy/seg?u="));
  assert.ok(url.includes("&exp="));
  assert.ok(url.includes("&sig="));
});
