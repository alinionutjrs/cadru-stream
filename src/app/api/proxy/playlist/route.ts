import { NextRequest } from "next/server";
import { verifyProxyUrl, signProxyUrl } from "@/lib/signing";
import { assertAllowedUpstream, isSaneWingUpstream, WING_CDN_HEADERS, withUpstreamSlot } from "@/lib/proxy-guard";

export const dynamic = "force-dynamic";

/**
 * Proxy playlist HLS: resemnează TOATE URI-urile din m3u8 (variante, segmente,
 * init, subtitrări, chei) cu URL-uri semnate — într-o singură trecere. Modul
 * wing (flag semnat w=1) propagă statutul pe toate URI-urile copil și cere
 * upstream-ului headerele de origine ale CDNs-urilor lane-urilor.
 */

type ProxyKind = "playlist" | "seg" | "sub";

function classify(line: string): ProxyKind {
  if (/\.vtt(\?|$)/i.test(line)) return "sub";
  if (/\.m3u8(\?|$)/i.test(line) || /playlist\.\w{1,5}(\?|$)/i.test(line)) return "playlist";
  return "seg";
}

function rewriteUri(uri: string, base: URL, wing: boolean): string | null {
  try {
    const resolved = new URL(uri, base).toString();
    return signProxyUrl(resolved, classify(uri), undefined, { wing });
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const verified = verifyProxyUrl("playlist", params.get("u") || "", params.get("exp") || "", params.get("sig") || "");
  if (!verified.ok) {
    return new Response(`Proxy refuzat: ${verified.reason}.`, { status: 403 });
  }
  const wing = verified.wing;
  let target: URL;
  try {
    if (wing) {
      if (!isSaneWingUpstream(verified.target)) return new Response("Upstream nepermis.", { status: 403 });
    } else {
      assertAllowedUpstream(verified.target);
    }
    target = new URL(verified.target);
  } catch {
    return new Response("Upstream nepermis.", { status: 403 });
  }

  try {
    return await withUpstreamSlot("media", async () => {
      const upstream = await fetch(target, {
        headers: wing ? { ...WING_CDN_HEADERS } : { "user-agent": "CADRUStream/2.0", accept: "*/*" },
        signal: AbortSignal.timeout(20000),
        cache: "no-store",
      });
      if (!upstream.ok || !upstream.body) {
        return new Response(`Upstream HLS indisponibil (${upstream.status}).`, { status: 502 });
      }
      const text = await upstream.text();
      const base = target;
      const lines = text.split(/\r?\n/).map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.startsWith("#")) {
          // EXT-X-MAP / EXT-X-KEY / EXT-X-MEDIA cu atribut URI="..."
          return line.replace(/URI="([^"]+)"/g, (match, uri) => {
            const rewritten = rewriteUri(uri, base, wing);
            return rewritten ? `URI="${rewritten}"` : match;
          });
        }
        const rewritten = rewriteUri(trimmed, base, wing);
        return rewritten ?? line;
      });
      return new Response(lines.join("\n"), {
        status: 200,
        headers: {
          "content-type": "application/vnd.apple.mpegurl",
          "cache-control": "no-store",
          "access-control-allow-origin": "*",
        },
      });
    }, 24);
  } catch {
    return new Response("Eroare proxy playlist.", { status: 502 });
  }
}
