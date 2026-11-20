import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import { sealRequest, openResponse } from "../src/lib/wing.ts";

before(() => {
  // fără stuburi DOM — plicul criptografic e pur node:crypto
});

test("plicul lumen-gate-v2: corp cerere conform, răspuns deschis cu cheia s2c", () => {
  const payload = Buffer.from(JSON.stringify({ path: "/Nebula/movie", payload: { tmdb: "1368337" } }), "utf8");
  const { body, responseKey, responseAad } = sealRequest(payload);

  // corp: keyId(1) + version(1) + ephPub(65) + nonce(12) + sealed(ciphertext||tag)
  assert.ok(body.length > 79 + 16, `corp prea scurt: ${body.length}`);
  assert.equal(body[0], 2, "key id trebuie să fie 2");
  assert.equal(body[1], 2, "versiunea plicului trebuie să fie 2");
  assert.equal(body[2], 0x04, "cheia efemeră trebuie să înceapă cu 0x04 (uncompressed)");

  // simulăm gatewayul: criptează răspunsul cu cheia s2c și AAD-ul de răspuns
  const replyJson = Buffer.from(
    JSON.stringify({ status: 200, data: { stream: [{ type: "hls", playlist: "https://nebula.bright67.online/hls/x/master.m3u8", captions: [{ url: "https://cdn.example/vtt", language: "en", type: "vtt" }] }] } }),
    "utf8"
  );
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", responseKey, nonce);
  cipher.setAAD(responseAad);
  const sealedReply = Buffer.concat([cipher.update(replyJson), cipher.final(), cipher.getAuthTag()]);

  const plain = openResponse(Buffer.concat([nonce, sealedReply]), responseKey, responseAad);
  const json = JSON.parse(plain.toString("utf8"));
  assert.equal(json.status, 200);
  assert.match(json.data.stream[0].playlist, /master\.m3u8$/);
});

test("binding direcțional: ciphertext de cerere nu se deschide ca răspuns", () => {
  const payload = Buffer.from('{"path":"/Light/series","payload":{"tmdb":"1","season":"1","episode":"1"}}', "utf8");
  const { body, responseKey, responseAad } = sealRequest(payload);
  const nonce = body.subarray(67, 79);
  const rest = body.subarray(79);
  // cheia/AAD de răspuns pe ciphertext de cerere → autentificarea trebuie să cadă
  assert.throws(() => openResponse(Buffer.concat([nonce, rest]), responseKey, responseAad));
});

test("structura corpului: nonce la 67, tag la coadă, payload escapat corect", () => {
  const payload = Buffer.from('{"path":"/Sirius/movie","payload":{"tmdb":"1396","season":"1","episode":"1"}}', "utf8");
  const { body } = sealRequest(payload);
  const sealedLen = body.length - 79;
  assert.ok(sealedLen >= payload.length + 16, "sealed trebuie să conțină plaintext + tag 16");
  assert.ok(sealedLen <= payload.length + 16 + 32, "fără padding neașteptat");
});
