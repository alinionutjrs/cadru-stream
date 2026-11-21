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
  options?: { wing?: boolean; vidora?: boolean }
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const flags = String((options?.wing ? 1 : 0) + (options?.vidora ? 2 : 0));
  const payload = `${kind}:${target}:${exp}:${flags}`;
  const sig = hmac(payload);
  const params = new URLSearchParams({ u: b64url(target), exp: String(exp), sig });
  if (flags !== "0") params.set("m", flags);
  return `/api/proxy/${kind}?${params.toString()}`;
}

export type VerifyResult =
  | { ok: true; target: string; kind: "playlist" | "seg" | "sub"; wing: boolean; vidora: boolean }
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
  // Contract semnături: v1 „kind:target:exp" (fără flags), v2 „kind:target:exp:flags"
  // (bit 1 = wing, bit 2 = vidora). Toate rămân valide.
  const target = fromB64url(u).toString("utf8");
  const a = Buffer.from(sig);
  const candidates: { flags: string; expected: string }[] = [
    { flags: "0", expected: hmac(`${kind}:${target}:${exp}`) },
    { flags: "0", expected: hmac(`${kind}:${target}:${exp}:0`) },
    { flags: "1", expected: hmac(`${kind}:${target}:${exp}:1`) },
    { flags: "2", expected: hmac(`${kind}:${target}:${exp}:2`) },
    { flags: "3", expected: hmac(`${kind}:${target}:${exp}:3`) },
  ];
  const match = candidates.find((c) => {
    const b = Buffer.from(c.expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
  if (!match) return { ok: false, reason: "bad-signature" };
  return { ok: true, target, kind, wing: match.flags === "1" || match.flags === "3", vidora: match.flags === "2" || match.flags === "3" };
}
