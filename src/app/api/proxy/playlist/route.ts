import { NextRequest } from "next/server";
import { createHmac } from "node:crypto";
import { verifyProxyUrl } from "@/lib/signing";
import { assertAllowedUpstream, withUpstreamSlot } from "@/lib/proxy-guard";

export const dynamic = "force-dynamic";

/**
 * Proxy playlist HLS: resemnează TOATE URI-urile din m3u8 (variante, segmente,
 * init, subtitrări, chei) cu URL-uri semnate — mecanism identic cu originalul
 * (u=<b64url>&exp=<unix>&sig=<hmac>), într-o singură trecere.
 */

type ProxyKind = "playlist" | "seg" | "sub";

function classify(line: string): ProxyKind {
  if (/\.vtt(\?|$)/i.test(line)) return "sub";
  if (/\.m3u8(\?|$)/i.test(line) || /playlist\.\w{1,5}(\?|$)/i.test(line)) return "playlist";
  return "seg";
}

function signTarget(kind: ProxyKind, target: string): string {
  const secret = process.env.MEDIA_SIGNING_SECRET || "cadru-dev-signing-secret";
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 4;
  const sig = createHmac("sha256", secret).update(`${kind}:${target}:${exp}`).digest("base64url");
  return `/api/proxy/${kind}?u=${Buffer.from(target).toString("base64url")}&exp=${exp}&sig=${sig}`;
}

function rewriteUri(uri: string, base: URL): string | null {
  try {
    const resolved = new URL(uri, base).toString();
    return signTarget(classify(uri), resolved);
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
  let target: URL;
  try {
    target = new URL(assertAllowedUpstream(verified.target));
  } catch {
    return new Response("Upstream nepermis.", { status: 403 });
  }

  try {
    return await withUpstreamSlot("media", async () => {
      const upstream = await fetch(target, {
        headers: { "user-agent": "CADRUStream/2.0", accept: "*/*" },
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
            const rewritten = rewriteUri(uri, base);
            return rewritten ? `URI="${rewritten}"` : match;
          });
        }
        const rewritten = rewriteUri(trimmed, base);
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
