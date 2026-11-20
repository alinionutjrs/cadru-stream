#!/usr/bin/env node
/**
 * Auditul aplicației LIVE originale (deploymentul de dinainte de implementare):
 * descarcă bundle-ul client din deploymentul Vercel original, extrage definițiile
 * serverelor (id + URL embed) și scrie docs/server-inventory-old.json.
 * Asigură comparația „înainte/după" cerută la secțiunea 3 din specificație.
 */
import { writeFileSync, mkdirSync } from "node:fs";

const BASE = process.argv[2] || "https://cadru-stream.vercel.app";

async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${res.status} la ${url}`);
  return res.text();
}

const home = await fetchText(BASE + "/");
const chunks = [...new Set([...home.matchAll(/\/_next\/static\/chunks\/[^"']+\.js/g)].map((m) => m[0]))];

let serverModule = null;
for (const chunk of chunks) {
  const text = await fetchText(BASE + chunk).catch(() => "");
  if (text.includes('"vidsrc"') && text.includes("vidsrc.net/embed")) {
    serverModule = text;
    break;
  }
}
if (!serverModule) {
  console.error("Nu am găsit modulul de servere în bundle-ul live.");
  process.exit(1);
}

const ids = ["vidsrc", "autoembed", "vidy", "moviesapi", "embedwave", "vidcore", "vidrift", "viduki"];
const embedServers = ids.map((id) => {
  // URL-ul apare în switch-ul buildEmbedUrl: case "id": return "https://..."+o
  const re = new RegExp(`case"${id}":return"([^"]+)`);
  const m = re.exec(serverModule.replace(/\s+/g, ""));
  return { id, embedUrlBase: m ? m[1] : null, variants: 1 };
});

const inventory = {
  generatedAt: new Date().toISOString(),
  source: BASE,
  embedServers: embedServers.filter((s) => s.embedUrlBase),
  nativeServers: ["wing", "direct"],
  wingInternal: ["nebula", "lisbon", "athens", "solara"],
  note: "Extrage din bundle-ul client al deploymentului original (identificatori + URL-uri reale).",
};

mkdirSync(new URL("../docs/", import.meta.url), { recursive: true });
const out = new URL("../docs/server-inventory-old.json", import.meta.url);
writeFileSync(out, JSON.stringify(inventory, null, 2));
console.log(`Inventar OLD scris: ${out.pathname}`);
console.log(JSON.stringify(inventory, null, 2));
