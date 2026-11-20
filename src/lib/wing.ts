/**
 * Rezolvatorul nativ Wing — canalul de stream HLS direct al platformei.
 *
 * Căile către gateway sunt șilate printr-un plic ECDH P-256 + AES-256-GCM
 * („lumen-gate-v2", key id 2): clientul generează o cheie efemeră, derivă două
 * chei AES din ECDH cu cheia statică a gatewayului (HKDF-SHA256, direcții
 * c2s/s2c), sigilează payload-ul și desigilează răspunsul în direcția opusă.
 * Construcția e portul 1:1 al protocolului public documentat de mai multe
 * cliențe independente (Swift tvOS, Go, Kotlin); nu modifică serverele — doar
 * le consumă exact ca playerul web al sursei.
 *
 * Răspunsul pe fiecare lane (server): { type, playlist, captions[] } — playlist
 * HLS master direct, playabil în playerul nostru (hls.js) fără iframe-uri.
 */

import { createCipheriv, createDecipheriv, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes } from "node:crypto";
import { withUpstreamSlot } from "./proxy-guard";

const GATE_LABEL = "lumen-gate-v2";
const GATE_KEY_ID = 2;
const GATE_VERSION = 2;
/** Cheia statică uncompressed P-256 a gatewayului (încapsulată în sealing WASM). */
const GATE_PUBLIC_KEY = Buffer.from(
  "045c88a0ae33c683a4872590b04b22f4774a4fe1c6ecf74785c74a919a71207ca94f9e6b5a7854c3aa3b44ee46bc444fea694b9f23bcd80f864ecbef48c1ef6e14",
  "hex"
);

const API_BASE = (process.env.WING_GATEWAY_URL || "https://api2.wing.st").replace(/\/+$/, "");
const LANE_TIMEOUT_MS = 9000;
const LANE_LIST_TIMEOUT_MS = 6000;
const LANE_LIST_TTL_MS = 5 * 60 * 1000;
/** Numerelor de lane le permitem doar litere/cifre/-/_ — devin segment de path. */
const LANE_NAME_RE = /^[A-Za-z0-9_-]{1,40}$/;

/** Ordinea de „acasă": Nebula pornește cel mai constant, urmează lane-urile 4K. */
const DEFAULT_LANES = ["Nebula", "Light", "Sirius", "Lisbon", "Athens", "Solara"];

function gateAad(ephemeralPub: Buffer, direction: 0x01 | 0x02): Buffer {
  return Buffer.concat([Buffer.from(GATE_LABEL), Buffer.from([0, direction, GATE_KEY_ID]), ephemeralPub]);
}

function hkdfKey(shared: Buffer, salt: Buffer, info: string): Buffer {
  return Buffer.from(hkdfSync("sha256", shared, salt, Buffer.from(info), 32));
}

interface SealedRequest {
  body: Buffer;
  responseKey: Buffer;
  responseAad: Buffer;
}

/** Sigilează un payload JSON în plicul gatewayului. */
export function sealRequest(payloadBytes: Buffer): SealedRequest {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const spki = Buffer.from(publicKey.export({ type: "spki", format: "der" }));
  // SPKI se termină cu punctul nes compresat (0x04 || X || Y, 65 octeți)
  const ephemeralPub = spki.subarray(spki.length - 65);
  const gatePub = createPublicKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: GATE_PUBLIC_KEY.subarray(1, 33).toString("base64url"),
      y: GATE_PUBLIC_KEY.subarray(33).toString("base64url"),
    },
    format: "jwk",
  });
  const shared = diffieHellman({ privateKey, publicKey: gatePub });
  const requestKey = hkdfKey(shared, ephemeralPub, `${GATE_LABEL}|c2s`);
  const responseKey = hkdfKey(shared, ephemeralPub, `${GATE_LABEL}|s2c`);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", requestKey, nonce);
  cipher.setAAD(gateAad(ephemeralPub, 0x01));
  const sealed = Buffer.concat([cipher.update(payloadBytes), cipher.final(), cipher.getAuthTag()]);
  const body = Buffer.concat([Buffer.from([GATE_KEY_ID, GATE_VERSION]), ephemeralPub, nonce, sealed]);
  return { body, responseKey, responseAad: gateAad(ephemeralPub, 0x02) };
}

/** Desigilează răspunsul gatewayului (nonce || ciphertext || tag). */
export function openResponse(raw: Buffer, responseKey: Buffer, responseAad: Buffer): Buffer {
  if (raw.length < 12 + 16) throw new Error("răspuns gateway malformed");
  const nonce = raw.subarray(0, 12);
  const tag = raw.subarray(raw.length - 16);
  const ciphertext = raw.subarray(12, raw.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", responseKey, nonce);
  decipher.setAAD(responseAad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export interface WingCaption {
  url: string;
  language: string;
}

export interface WingStream {
  type: string;
  playlist: string;
  captions: WingCaption[];
}

interface GateStream {
  type?: string;
  playlist?: string;
  captions?: { url?: string; language?: string; type?: string }[];
}

/** Cheamă gatewayul pentru o lane și returnează stream-urile desigilate. */
async function callLane(
  laneName: string,
  kind: "movie" | "series",
  payload: { tmdb: string; season?: string; episode?: string }
): Promise<WingStream[] | null> {
  if (!LANE_NAME_RE.test(laneName)) throw new Error("lane invalidă");
  const path = `/${laneName}/${kind}`;
  const raw = Buffer.from(JSON.stringify({ path, payload }), "utf8");
  const { body, responseKey, responseAad } = sealRequest(raw);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LANE_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/g`, {
      method: "POST",
      body: new Uint8Array(body),
      headers: {
        "content-type": "text/plain;charset=UTF-8",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        referer: "https://cinejoy.pk/",
        origin: "https://cinejoy.pk",
        accept: "*/*",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (res.status === 404 || res.status === 410) return null; // titlul nu e pe lane
    if (!res.ok) throw new Error(`gateway HTTP ${res.status}`);
    const rawBuf = Buffer.from(await res.arrayBuffer());
    const plain = openResponse(rawBuf, responseKey, responseAad);
    const json = JSON.parse(plain.toString("utf8")) as { status?: number; data?: { stream?: GateStream[]; error?: string } };
    if (json.status === 404) return null;
    const streams = json.data?.stream || [];
    const out: WingStream[] = [];
    for (const s of streams) {
      const playlist = (s.playlist || "").trim();
      if (!playlist) continue;
      const type = (s.type || "hls").toLowerCase();
      if (type !== "hls" && type !== "m3u8" && type !== "mp4") continue;
      const captions: WingCaption[] = [];
      for (const c of s.captions || []) {
        const url = (c.url || "").trim();
        if (!url) continue;
        captions.push({ url, language: (c.language || "und").slice(0, 8).toLowerCase() });
      }
      out.push({ type: type === "m3u8" ? "hls" : type, playlist, captions });
    }
    return out.length ? out : null;
  } finally {
    clearTimeout(timer);
  }
}

let lanesCache: { lanes: string[]; at: number } | null = null;

/** Lista de lane-uri activă („/servers"), cu fallback pe setul cunoscut. */
export async function fetchWingLanes(): Promise<string[]> {
  if (lanesCache && Date.now() - lanesCache.at < LANE_LIST_TTL_MS) return lanesCache.lanes;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LANE_LIST_TIMEOUT_MS);
    const res = await fetch(`${API_BASE}/servers`, {
      headers: {
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
        referer: "https://cinejoy.pk/",
        origin: "https://cinejoy.pk",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { servers?: { name?: string; status?: string; "4k"?: boolean }[] };
      const lanes: string[] = [];
      for (const s of data.servers || []) {
        const name = (s.name || "").trim();
        if (s.status === "ok" && LANE_NAME_RE.test(name) && !lanes.includes(name)) lanes.push(name);
      }
      if (lanes.length) {
        // 4K primele (ca pe site), Nebula rămâne prioritară pentru pornire rapidă
        const order = ["Nebula"];
        for (const l of lanes) if (l !== "Nebula") order.push(l);
        lanesCache = { lanes: order, at: Date.now() };
        return order;
      }
    }
  } catch {
    // fallback mai jos
  }
  lanesCache = { lanes: [...DEFAULT_LANES], at: Date.now() };
  return [...DEFAULT_LANES];
}

export interface WingResolveResult {
  stream: WingStream;
  lane: string;
  attempts: string[];
}

/** Încearcă lane-urile pe rând și returnează primul stream funcțional. */
export async function wingResolve(
  kind: "movie" | "series",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<WingResolveResult | null> {
  return withUpstreamSlot("resolve", async () => {
    const lanes = await fetchWingLanes();
    const attempts: string[] = [];
    const payload: { tmdb: string; season?: string; episode?: string } = { tmdb: tmdbId };
    if (kind === "series") {
      payload.season = season || "1";
      payload.episode = episode || "1";
    }
    for (const lane of lanes) {
      attempts.push(lane);
      try {
        const streams = await callLane(lane, kind, payload);
        if (streams && streams.length) {
          return { stream: streams[0], lane, attempts };
        }
      } catch {
        // următoarea lane — o lane moartă nu cade rezoluția
      }
    }
    return null;
  }, 10);
}
