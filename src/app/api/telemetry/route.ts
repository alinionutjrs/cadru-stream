import { NextRequest } from "next/server";
import { rateLimit, clientIp, jsonError } from "@/lib/api-guard";

export const dynamic = "force-dynamic";

const MAX_METRICS = 2000;
const counters = new Map<string, { value: number; updated: number }>();

function bump(name: string, delta: number): void {
  const current = counters.get(name);
  counters.set(name, { value: (current?.value || 0) + delta, updated: Date.now() });
  if (counters.size > MAX_METRICS) {
    const oldest = [...counters.entries()].sort((a, b) => a[1].updated - b[1].updated)[0];
    if (oldest) counters.delete(oldest[0]);
  }
}

export async function POST(request: NextRequest) {
  if (!rateLimit(`telemetry:${clientIp(request)}`, 120, 60_000)) {
    return jsonError("Limită cereri atinsă.", 429);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Corp invalid.", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Corp invalid.", 400);
  const { name, value } = body as { name?: unknown; value?: unknown };
  if (typeof name !== "string" || name.length === 0 || name.length > 60 || !/^[a-z0-9_.-]+$/i.test(name)) {
    return jsonError("Nume metrică invalid.", 400);
  }
  const delta = typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(value, -1000), 1000) : 1;
  bump(name, delta);
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
