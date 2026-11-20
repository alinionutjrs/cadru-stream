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
