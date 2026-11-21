import { NextRequest } from "next/server";
import { verifyProxyUrl, signProxyUrl } from "@/lib/signing";
import { assertAllowedUpstream, isSaneWingUpstream, WING_CDN_HEADERS, VIDORA_CDN_HEADERS, withUpstreamSlot } from "@/lib/proxy-guard";

export const dynamic = "force-dynamic";

/**
 * Proxy playlist HLS, conștient de conținut: rescrie TOATE URI-urile din m3u8
 * (variante, segmente, init, subtitrări, chei) cu URL-uri semnate. CDN-urile
 * VidSpark deghizează playlisturile („*.js”) și segmentele („*.webp”), deci
 * clasificarea pe extensie nu e sigură: copiii fără .vtt sunt semnați ca
 * „playlist” iar acest route servește conținut brut (segmente, chei AES-128)
 * atunci când corpul nu începe cu #EXTM3U — cu suport de Range. Modul wing
 * (flag semnat w=1) și modul vidora (m=2) propagă statutul pe toți copiii și
 * cer upstream-ului headerele de origine ale CDN-urilor respective.
 */

type ProxyKind = "playlist" | "seg" | "sub";

function rewriteUri(uri: string, base: URL, wing: boolean, vidora: boolean): string | null {
  try {
    const resolved = new URL(uri, base).toString();
    const kind: ProxyKind = /\.vtt(\?|$)/i.test(uri) ? "sub" : "playlist";
    return signProxyUrl(resolved, kind, undefined, { wing, vidora });
  } catch {
    return null;
  }
}

function rewritePlaylist(text: string, base: URL, wing: boolean, vidora: boolean): string {
  const lines = text.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.startsWith("#")) {
      // EXT-X-MAP / EXT-X-KEY / EXT-X-MEDIA cu atribut URI="..."
      return line.replace(/URI="([^"]+)"/g, (match, uri) => {
        const rewritten = rewriteUri(uri, base, wing, vidora);
        return rewritten ? `URI="${rewritten}"` : match;
      });
    }
    const rewritten = rewriteUri(trimmed, base, wing, vidora);
    return rewritten ?? line;
  });
  return lines.join("\n");
}

const DECODER = new TextDecoder();

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const verified = verifyProxyUrl("playlist", params.get("u") || "", params.get("exp") || "", params.get("sig") || "");
  if (!verified.ok) {
    return new Response(`Proxy refuzat: ${verified.reason}.`, { status: 403, headers: { "access-control-allow-origin": "*" } });
  }
  const wing = verified.wing;
  const vidora = verified.vidora;
  let target: URL;
  try {
    if (wing || vidora) {
      if (!isSaneWingUpstream(verified.target)) return new Response("Upstream nepermis.", { status: 403, headers: { "access-control-allow-origin": "*" } });
    } else {
      assertAllowedUpstream(verified.target);
    }
    target = new URL(verified.target);
  } catch {
    return new Response("Upstream nepermis.", { status: 403, headers: { "access-control-allow-origin": "*" } });
  }

  try {
    return await withUpstreamSlot("media", async () => {
      // O încercare de retry pe erori tranziente upstream (502/503/504) — CDN-urile
      // sursă mai „blipează" o dată la re-rezolvare; hls.js recuperează, dar un
      // singur retry elimină zguduirea vizibilă la pornire.
      const headers = vidora ? { ...VIDORA_CDN_HEADERS } : wing ? { ...WING_CDN_HEADERS } : { "user-agent": "CADRUStream/2.0", accept: "*/*" };
      let upstream = await fetch(target, { headers, signal: AbortSignal.timeout(30000), cache: "no-store" });
      if ((!upstream.ok || !upstream.body) && [502, 503, 504].includes(upstream.status)) {
        await new Promise((r) => setTimeout(r, 300));
        upstream = await fetch(target, { headers, signal: AbortSignal.timeout(30000), cache: "no-store" });
      }
      if (!upstream.ok || !upstream.body) {
        return new Response(`Upstream HLS indisponibil (${upstream.status}).`, { status: 502, headers: { "access-control-allow-origin": "*" } });
      }
      const buffer = await upstream.arrayBuffer();
      const head = DECODER.decode(buffer.slice(0, 8));

      // Nu e playlist (segment deghizat, cheie AES-128 etc.) → passthrough brut cu Range.
      if (!head.startsWith("#EXTM3U")) {
        const size = buffer.byteLength;
        const contentType = upstream.headers.get("content-type") || "application/octet-stream";
        const cacheControl = upstream.headers.get("cache-control") || "public, max-age=86400";
        const baseHeaders: Record<string, string> = {
          "content-type": contentType,
          "cache-control": cacheControl,
          "accept-ranges": "bytes",
          "access-control-allow-origin": "*",
        };
        const rangeHeader = request.headers.get("range");
        const match = rangeHeader ? /bytes=(\d*)-(\d*)/.exec(rangeHeader) : null;
        if (match) {
          let start = match[1] ? parseInt(match[1], 10) : 0;
          const end = match[2] ? Math.min(parseInt(match[2], 10), size - 1) : size - 1;
          if (Number.isNaN(start) || start > end || start >= size) {
            return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}`, "access-control-allow-origin": "*" } });
          }
          const slice = buffer.slice(start, end + 1);
          return new Response(slice, {
            status: 206,
            headers: { ...baseHeaders, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(slice.byteLength) },
          });
        }
        return new Response(buffer, { status: upstream.status === 206 ? 200 : upstream.status, headers: { ...baseHeaders, "content-length": String(size) } });
      }

      // Playlist (master sau variantă, inclusiv „*.js” deghizate) → rescriem URI-urile.
      const text = DECODER.decode(buffer);
      return new Response(rewritePlaylist(text, target, wing, vidora), {
        status: 200,
        headers: {
          "content-type": "application/vnd.apple.mpegurl",
          "cache-control": "no-store",
          "access-control-allow-origin": "*",
        },
      });
    }, 24);
  } catch {
    return new Response("Eroare proxy playlist.", { status: 502, headers: { "access-control-allow-origin": "*" } });
  }
}
