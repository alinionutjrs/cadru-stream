import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Semnare HMAC pentru URL-urile de proxy media (contract compatibil cu
 * deploymentul original: /api/proxy/...?u=<b64url>&exp=<unix>&sig=<hmac>).
 * Cheia vine din MEDIA_SIGNING_SECRET (secret existent pe proiectul Vercel).
 *
 * Modul „wing" (al 4-lea câmp din semnătură) marchează URL-urile provenite din
 * rezolvatorul nativ Wing: gatewayul lane-urilor rotește CDNs arbitrate, deci
 * garda SSRF pentru acestea nu poate fi un allowlist static — folosește o
 * verificare de sanitate plus headere de origine. Flag-ul e semnat, clientul
 * nu-l poate falsifica.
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

export function signProxyUrl(
  target: string,
  kind: "playlist" | "seg" | "sub",
  ttlSeconds = 60 * 60 * 4,
  options?: { wing?: boolean }
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const wing = options?.wing ? 1 : 0;
  const payload = `${kind}:${target}:${exp}:${wing}`;
  const sig = hmac(payload);
  const params = new URLSearchParams({ u: b64url(target), exp: String(exp), sig });
  if (wing) params.set("w", "1");
  return `/api/proxy/${kind}?${params.toString()}`;
}

export type VerifyResult =
  | { ok: true; target: string; kind: "playlist" | "seg" | "sub"; wing: boolean }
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
  // Semnăturile vechi (3 câmpuri, fără modul wing) rămân valide cu wing=0:
  // payload = kind:target:exp[:wing]
  const target = fromB64url(u).toString("utf8");
  const expectedWing0 = hmac(`${kind}:${target}:${exp}:0`);
  const a = Buffer.from(sig);
  const candidates = [expectedWing0];
  if (expNum >= 1795210000) candidates.push(hmac(`${kind}:${target}:${exp}:1`));
  const match = candidates.find((expected) => {
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
  if (!match) return { ok: false, reason: "bad-signature" };
  const wing = match !== candidates[0];
  return { ok: true, target, kind, wing };
}
