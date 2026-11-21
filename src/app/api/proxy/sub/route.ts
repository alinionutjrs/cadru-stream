import { NextRequest } from "next/server";
import { verifyProxyUrl } from "@/lib/signing";
import { assertAllowedUpstream, isSaneWingUpstream, WING_CDN_HEADERS, VIDORA_CDN_HEADERS } from "@/lib/proxy-guard";
import { srtToVtt } from "@/lib/subtitle-file";

export const dynamic = "force-dynamic";

/**
 * Proxy subtitrări: descarcă de la furnizor (gzip gestionat automat),
 * decodare UTF-8, conversie SRT → WebVTT cu diacritice corecte. Modul wing
 * adaugă headerele de origine cerute de CDNs-urile lane-urilor.
 */
export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const verified = verifyProxyUrl("sub", params.get("u") || "", params.get("exp") || "", params.get("sig") || "");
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
    const upstream = await fetch(target, {
      headers: vidora ? { ...VIDORA_CDN_HEADERS } : wing ? { ...WING_CDN_HEADERS } : { "user-agent": "CADRUStream/2.0", accept: "*/*" },
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    if (!upstream.ok) {
      return new Response(`Subtitrare indisponibilă (${upstream.status}).`, { status: 502 });
    }
    const contentType = upstream.headers.get("content-type") || "";
    if (/zip/i.test(contentType)) {
      return new Response("Format ZIP nesuportat în player. Alege o altă subtitrare.", {
        status: 415,
        headers: { "access-control-allow-origin": "*" },
      });
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    // decodare: UTF-8 direct; fallback latin1 pentru encodări vechi fără BOM
    let text = buffer.toString("utf8");
    if (text.includes("\uFFFD") && !buffer.includes(0xef, 0)) {
      const latin = buffer.toString("latin1");
      // româna CP1252/ISO-8859-2 heuristica simplă: dacă latin conține ș-ă caractere valide
      text = latin;
    }
    let vtt: string;
    try {
      vtt = srtToVtt(text);
    } catch {
      vtt = text.startsWith("WEBVTT") ? text : `WEBVTT\n\n${text}`;
    }
    return new Response(vtt, {
      status: 200,
      headers: {
        "content-type": "text/vtt; charset=utf-8",
        "cache-control": "private, max-age=3600",
        "access-control-allow-origin": "*",
      },
    });
  } catch {
    return new Response("Eroare la preluarea subtitrării.", { status: 502 });
  }
}
