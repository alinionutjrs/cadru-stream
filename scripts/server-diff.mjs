#!/usr/bin/env node
/**
 * Comparația automată a configurațiilor serverelor ÎNAINTE și DUPĂ implementare.
 * Sursa „înainte": docs/server-inventory-old.json (generat din bundle-ul
 * deploymentului live original de scripts/audit-old-app.mjs).
 * Sursa „după": docs/server-inventory.json (registry curent).
 */
import { readFileSync, existsSync, writeFileSync } from "node:fs";

const beforePath = new URL("../docs/server-inventory-old.json", import.meta.url);
const afterPath = new URL("../docs/server-inventory.json", import.meta.url);

if (!existsSync(beforePath) || !existsSync(afterPath)) {
  console.error("Lipsesc inventarele. Rulează întâi audit-old-app.mjs și server-inventory.mjs.");
  process.exit(1);
}

const before = JSON.parse(readFileSync(beforePath, "utf8"));
const after = JSON.parse(readFileSync(afterPath, "utf8"));

const beforeIds = new Set(before.embedServers.map((s) => s.id));
const afterIds = new Set(after.embedServers.map((s) => s.id));

const missing = [...beforeIds].filter((id) => !afterIds.has(id));
const added = [...afterIds].filter((id) => !beforeIds.has(id));
const changed = [...beforeIds].filter((id) => afterIds.has(id)).map((id) => {
  const b = before.embedServers.find((s) => s.id === id);
  const a = after.embedServers.find((s) => s.id === id);
  return {
    id,
    urlUnchanged: b.embedUrlBase === a.embedUrlBase,
    alias: a.alias,
  };
});

const report = {
  generatedAt: new Date().toISOString(),
  rule: "REGULA ABSOLUTĂ: toate serverele existente păstrate cu ID-uri și URL-uri identice.",
  preservedCount: changed.filter((c) => c.urlUnchanged).length + missing.length === 0 ? changed.length : changed.filter((c) => c.urlUnchanged).length,
  missing,
  added,
  changed,
  urlIntegrityOk: missing.length === 0 && changed.every((c) => c.urlUnchanged),
  nativeServersBefore: before.nativeServers,
  nativeServersAfter: after.nativeServers,
  wingInternalBefore: before.wingInternal,
  wingInternalAfter: after.wingInternal,
};

const out = new URL("../docs/server-diff.json", import.meta.url);
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (!report.urlIntegrityOk) {
  console.error("✗ INTEGRITATE SPARSĂ — servere lipsă sau URL-uri modificate!");
  process.exit(2);
}
console.log("✓ Integritatea serverelor este păstrată.");
