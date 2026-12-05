#!/usr/bin/env node
/**
 * Mesure du First Load JS gzippé par route (informatif, ne bloque rien).
 * Usage : node mesure-poids-routes.mjs <dossier-du-build> <sortie.json> [préfixe=/apporteur]
 * Source : .next/server/app/**\/page_client-reference-manifest.js (entryJSFiles :
 * page + layouts) + rootMainFiles de .next/build-manifest.json. Chunks dédupliqués.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import vm from "node:vm";

const args = process.argv.slice(2);
// --strict : un chunk listé mais absent du disque est une FAUTE (exit 1), pas 0 octet.
const strict = args.includes("--strict");
const [dir, out, prefix = "/apporteur"] = args.filter((a) => a !== "--strict");
const absents = new Set();
const next = path.join(dir, ".next");
const gz = new Map();
const taille = (rel) => {
  if (!gz.has(rel)) {
    const f = path.join(next, rel);
    if (!fs.existsSync(f)) absents.add(rel);
    gz.set(rel, fs.existsSync(f) ? zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length : 0);
  }
  return gz.get(rel);
};

let racine = [];
try {
  const bm = JSON.parse(fs.readFileSync(path.join(next, "build-manifest.json"), "utf8"));
  racine = (bm.rootMainFiles ?? []).filter((f) => f.endsWith(".js"));
} catch {
  console.warn("build-manifest.json illisible : racine = []");
}

const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

const routes = {};
const base = path.join(next, "server", "app");
for (const f of walk(base).filter((p) => p.endsWith("page_client-reference-manifest.js"))) {
  const sandbox = { globalThis: { __RSC_MANIFEST: {} } };
  vm.runInNewContext(fs.readFileSync(f, "utf8"), sandbox);
  for (const [cle, m] of Object.entries(sandbox.globalThis.__RSC_MANIFEST)) {
    const route = cle.replace(/\/page$/, "") || "/";
    const fichiers = new Set(racine);
    for (const liste of Object.values(m.entryJSFiles ?? {}))
      for (const x of liste) if (x.endsWith(".js")) fichiers.add(x);
    let total = 0;
    for (const x of fichiers) total += taille(x);
    routes[route] = { ko: +(total / 1024).toFixed(1), chunks: fichiers.size };
  }
}
const garde = Object.fromEntries(Object.entries(routes).filter(([r]) => r.startsWith(prefix)));
console.log(
  `${Object.keys(routes).length} routes lues, ${Object.keys(garde).length} sous ${prefix}`,
);
if (!Object.keys(garde).length) console.log("Exemples :", Object.keys(routes).slice(0, 10));
fs.writeFileSync(out, JSON.stringify(garde, null, 1));
if (strict && absents.size) {
  console.error(
    `✖ ${absents.size} chunk(s) listé(s) mais absent(s) du disque (mesure sous-estimée) :\n` +
      [...absents]
        .sort()
        .map((x) => "  " + x)
        .join("\n"),
  );
  process.exit(1);
}
