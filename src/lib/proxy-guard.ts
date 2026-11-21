/**
 * Gardă SSRF pentru proxy-ul media: doar https, doar gazde din allowlist.
 * Allowlistul acoperă exact upstream-urile folosite de rezolvator și
 * furnizorii de subtitrări. Extensibilă strict prin cod, nu prin query.
 */

const ALLOWED_HOST_SUFFIXES = [
  // upstream HLS nativ (rezolvatorul Wing)
  "bright67.online",
  "vidking.net",
  "vemsy.net",
  // subtitrări
  "strem.io",
  "opensubtitles.org",
  "api.opensubtitles.com",
  "subdl.com",
  "api.subdl.com",
  "subs.ro",
  "www.subs.ro",
  "api.subs.ro",
  "podnapisi.net",
  "subsource.net",
];

const BLOCKED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "169.254.169.254",
  "metadata.google.internal",
]);

export function isAllowedUpstream(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (BLOCKED_HOSTS.has(host)) return false;
    if (host.endsWith(".internal") || host.endsWith(".local")) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false; // IP-uri literale
    if (host.includes(":")) return false;
    return ALLOWED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith("." + suffix));
  } catch {
    return false;
  }
}

/**
 * Verificare de sanitate pentru upstream-urile Wing semnate cu flag-ul „w=1".
 * Gatewayul lane-urilor rotește CDNs arbitrate, deci aici nu există allowlist
 * static: https obligatoriu, fără gazde locale/internale/IP literal, hostname
 * public rezonabil. URL-ul a ajuns aici doar printr-o semnătură validă emisă de
 * rezolvatorul nostru server-side.
 */
export function isSaneWingUpstream(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (!host || host.length > 253) return false;
    if (BLOCKED_HOSTS.has(host)) return false;
    if (host === "*.localhost" || host.endsWith(".localhost")) return false;
    if (host.endsWith(".internal") || host.endsWith(".local") || host.endsWith(".home.arpa")) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      // IP literal public refuzat prin politcă — lane-urile trimit hostnameuri
      return false;
    }
    if (host.includes(":")) return false;
    if (!host.includes(".")) return false;
    if (/^(10|127|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)) return false;
    if (host.startsWith("169.254.")) return false;
    return true;
  } catch {
    return false;
  }
}

/** Headerele de origine cerute de CDNs-urile lane-urilor Wing (manifest + segmente + subtitrări). */
export const WING_CDN_HEADERS: Record<string, string> = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  referer: "https://cinejoy.pk/",
  origin: "https://cinejoy.pk",
  accept: "*/*",
};

/** Headerele de origine pentru CDNs-urile VidSpark (hls2 + track-uri VTT). */
export const VIDORA_CDN_HEADERS: Record<string, string> = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  referer: "https://moviesapi.to/",
  origin: "https://moviesapi.to",
  accept: "*/*",
};

export function assertAllowedUpstream(rawUrl: string): string {
  if (!isAllowedUpstream(rawUrl)) {
    throw new Error(`Upstream nepermis: ${new URL(rawUrl, "https://x.invalid").host || "invalid"}`);
  }
  return rawUrl;
}

/** Limitează numărul de cereri concurente per tip (metadata/resolve/media). */
const buckets = new Map<string, { active: number; queued: number; waiters: (() => void)[] }>();

export async function withUpstreamSlot<T>(bucket: string, fn: () => Promise<T>, limit = 16): Promise<T> {
  let b = buckets.get(bucket);
  if (!b) {
    b = { active: 0, queued: 0, waiters: [] };
    buckets.set(bucket, b);
  }
  if (b.active >= limit) {
    b.queued++;
    await new Promise<void>((resolve) => b!.waiters.push(resolve));
    b.queued--;
  }
  b.active++;
  try {
    return await fn();
  } finally {
    b.active--;
    const next = b.waiters.shift();
    if (next) next();
  }
}

export function bucketStats(bucket: string): { active: number; queued: number } {
  const b = buckets.get(bucket);
  return b ? { active: b.active, queued: b.queued } : { active: 0, queued: 0 };
}
