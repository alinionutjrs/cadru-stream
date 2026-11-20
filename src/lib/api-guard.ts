import { NextRequest } from "next/server";
import { ZodError, ZodType } from "zod";

/** Rate limiting în memorie per instanță (fereastră glisantă). */
const windows = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (windows.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    windows.set(key, arr);
    return false;
  }
  arr.push(now);
  windows.set(key, arr);
  if (windows.size > 500) {
    const first = windows.keys().next().value;
    if (first) windows.delete(first);
  }
  return true;
}

export function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

export function jsonError(message: string, status: number, extra: Record<string, unknown> = {}): Response {
  return Response.json({ error: message, ...extra }, { status, headers: { "cache-control": "no-store" } });
}

export async function parseQuery<T>(request: NextRequest, schema: ZodType<T>): Promise<{ data: T; error: Response } | { data: null; error: Response }> {
  try {
    const raw = Object.fromEntries(new URL(request.url).searchParams.entries());
    const data = schema.parse(raw);
    return { data, error: jsonError("", 500) };
  } catch (err) {
    if (err instanceof ZodError) {
      return { data: null, error: jsonError("Parametri invalizi.", 400, { issues: err.issues.slice(0, 4).map((i) => `${i.path.join(".")}: ${i.message}`) }) };
    }
    return { data: null, error: jsonError("Cerere invalidă.", 400) };
  }
}
