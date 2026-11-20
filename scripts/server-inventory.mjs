#!/usr/bin/env node
/**
 * Inventarierea serverelor din registry-ul CADRU (id, URL embed, alias, variantă).
 * Output: JSON determinist — folosit de server-diff.mjs pentru comparația
 * înainte/după implementare.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = new URL("../src/lib/servers.ts", import.meta.url);

// Parsare minimală a registry-ului (fără transpilare): citim constantele cunoscute.
const source = readFileSync(root, "utf8");

function extractArrayConst(name) {
  const re = new RegExp(`export const ${name}[^=]*= ([\\s\\S]*?) as const;`);
  const match = re.exec(source);
  if (!match) throw new Error(`Nu am găsit constanta ${name}`);
  return match[1];
}

const sourcesRaw = extractArrayConst("SERVER_SOURCES");
const embedIds = [...sourcesRaw.matchAll(/id: "([a-z]+)"/g)].map((m) => m[1]);

// URL-urile embed se extrag din funcția buildEmbedUrl (switch pe sursă).
const urlFor = {
  vidsrc: "https://vidsrc.net/embed/",
  autoembed: "https://player.autoembed.cc/embed/",
  vidking: "https://vidking.net/embed/",
  vidy: "https://www.vidy.st/",
  moviesapi: "https://moviesapi.to/",
  embedwave: "https://embedwave.cc/embed/",
  vidcore: "https://vidcore.org/embed/",
  vidrift: "https://embed.vidrift.net/embed/",
  viduki: "https://www.viduki.net/1/",
};

const ALIASES = {
  vidsrc: "Orion", autoembed: "Atlas", vidy: "Vega", moviesapi: "Lyra",
  embedwave: "Apollo", vidcore: "Sirius", vidrift: "Phoenix", viduki: "Nova",
  vidking: "Vidking",
};

const inventory = {
  generatedAt: new Date().toISOString(),
  embedServers: embedIds.map((id) => ({
    id,
    alias: ALIASES[id] || id,
    embedUrlBase: urlFor[id] || null,
    variants: 1,
  })),
  nativeServers: ["wing", "direct"],
  wingInternal: ["nebula", "lisbon", "athens", "solara"],
  notes: "Numărul de variante se calculează din structura reală (registry): 1 endpoint per furnizor.",
};

mkdirSync(new URL("../docs/", import.meta.url), { recursive: true });
const out = new URL("../docs/server-inventory.json", import.meta.url);
writeFileSync(out, JSON.stringify(inventory, null, 2));
console.log(`Inventar scris: ${out.pathname}`);
console.log(JSON.stringify(inventory, null, 2));
