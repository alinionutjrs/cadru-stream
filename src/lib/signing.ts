import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Semnare HMAC pentru URL-urile de proxy media (identic contract cu
 * deploymentul original: /api/proxy/...?u=<b64url>&exp=<unix>&sig=<hmac>).
 * Cheia vine din MEDIA_SIGNING_SECRET (secret existent pe proiectul Vercel).
 */
function secret(): string {
  return process.env.MEDIA_SIGNING_SECRET || "cadru-dev-signing-secret";
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromB64url(input: string): Buffer {
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function hmac(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function signProxyUrl(target: string, kind: "playlist" | "seg" | "sub", ttlSeconds = 60 * 60 * 4): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${kind}:${target}:${exp}`;
  const sig = hmac(payload);
  const params = new URLSearchParams({ u: b64url(target), exp: String(exp), sig });
  return `/api/proxy/${kind}?${params.toString()}`;
}

export type VerifyResult =
  | { ok: true; target: string; kind: "playlist" | "seg" | "sub" }
  | { ok: false; reason: "bad-request" | "expired" | "bad-signature" };

export function verifyProxyUrl(kindParam: string, u: string, exp: string, sig: string): VerifyResult {
  if (
    typeof u !== "string" || u.length === 0 || u.length > 4096 ||
    typeof exp !== "string" || !/^\d{1,12}$/.test(exp) ||
    typeof sig !== "string" || sig.length === 0 || sig.length > 128
  ) {
    return { ok: false, reason: "bad-request" };
  }
  const kind = kindParam as VerifyResult extends { ok: true; kind: infer K } ? K : never;
  if (!["playlist", "seg", "sub"].includes(kind)) return { ok: false, reason: "bad-request" };
  const expNum = Number(exp);
  if (expNum * 1000 < Date.now()) return { ok: false, reason: "expired" };
  const expected = hmac(`${kind}:${fromB64url(u).toString("utf8")}:${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "bad-signature" };
  return { ok: true, target: fromB64url(u).toString("utf8"), kind };
}
