import { NextRequest } from "next/server";
import { verifyProxyUrl } from "@/lib/signing";
import { assertAllowedUpstream, isSaneWingUpstream, WING_CDN_HEADERS, VIDORA_CDN_HEADERS, withUpstreamSlot } from "@/lib/proxy-guard";

export const dynamic = "force-dynamic";

/** Proxy segmente media: passthrough cu Range, TTL cache și CORS. */
export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const verified = verifyProxyUrl("seg", params.get("u") || "", params.get("exp") || "", params.get("sig") || "");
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

  const range = request.headers.get("range");
  try {
    return await withUpstreamSlot("media", async () => {
      const upstream = await fetch(target, {
        headers: {
          ...(vidora ? VIDORA_CDN_HEADERS : wing ? WING_CDN_HEADERS : { "user-agent": "CADRUStream/2.0", accept: "*/*" }),
          ...(range ? { range } : {}),
        },
        signal: AbortSignal.timeout(45000),
        cache: "no-store",
      });
      if (!upstream.ok || !upstream.body) {
        return new Response(`Segment indisponibil (${upstream.status}).`, { status: upstream.status === 416 ? 416 : 502 });
      }
      const headers = new Headers();
      const passthrough = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"];
      for (const key of passthrough) {
        const value = upstream.headers.get(key);
        if (value) headers.set(key, value);
      }
      if (!headers.has("content-type")) headers.set("content-type", "application/octet-stream");
      headers.set("cache-control", "public, max-age=86400");
      headers.set("access-control-allow-origin", "*");
      return new Response(upstream.body, { status: upstream.status, headers });
    }, 24);
  } catch {
    return new Response("Eroare proxy segment.", { status: 502 });
  }
}
