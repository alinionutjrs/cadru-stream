import { NextResponse, type NextRequest } from "next/server";

/**
 * CSP cu nonce per-request (hardening XSS):
 * — Browserele moderne (CSP2+): nonce-ul e prezent → 'unsafe-inline' este IGNORAT,
 *   deci doar script-urile marcate cu nonce (ale Next.js, injectate automat) rulează.
 * — Browserele TV vechi (WebKit pe webOS/Tizen 3): nu cunosc nonce → cad înapoi
 *   pe 'unsafe-inline' → aplicația continuă să funcționeze (graceful degradation).
 * Fără 'strict-dynamic' ca să nu rupem browserele TV vechi.
 */
export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID().replaceAll("-", ""));

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'unsafe-inline' https://vercel.live`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' blob: data: https:",
    "media-src 'self' blob: https:",
    "connect-src 'self' https: wss:",
    "frame-src https:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // Next.js citește antetul CSP din request și marchează automat script-urile proprii cu nonce
  requestHeaders.set("content-security-policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // middleware-ul nu stă în fața resurselor statice, a API-ului de media/streaming
  // și a paginilor PRERENDERATE static (HTML-ul lor e generat la build, fără nonce —
  // primesc CSP-ul static din next.config; nonce-ul contează pe paginile cu SSR de date)
  matcher: ["/((?!_next/static|_next/image|api|icon-|og.png|manifest.webmanifest|sw.js|webos|robots.txt|calendar|diagnostics|history|offline|settings|watchlist).*)"],
};
