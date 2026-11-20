/**
 * Statistici în memorie pentru serverele Wing interne (nebula, lisbon,
 * athens, solara) — format compatibil cu /api/health din deploymentul original.
 */

export interface SourceStat {
  name: string;
  successes: number;
  failures: number;
  consecutive: number;
  latencyMs: number;
  checkedAt: number;
  retryAt: number;
}

const sourceStats = new Map<string, SourceStat>(
  ["nebula", "light", "sirius", "lisbon", "athens", "solara"].map((name) => [
    name,
    { name, successes: 0, failures: 0, consecutive: 0, latencyMs: 0, checkedAt: 0, retryAt: 0 },
  ])
);

export function recordSourceResult(server: string, success: boolean, latencyMs = 0): void {
  const stat = sourceStats.get(server) || sourceStats.get("nebula");
  if (!stat) return;
  if (success) {
    stat.successes++;
    stat.consecutive = 0;
    stat.latencyMs = latencyMs || stat.latencyMs;
  } else {
    stat.failures++;
    stat.consecutive++;
  }
  stat.checkedAt = Date.now();
}

export function getSourceStats(): SourceStat[] {
  return [...sourceStats.values()];
}
