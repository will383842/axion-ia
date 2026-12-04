#!/usr/bin/env node
// Usage : node mesure-first-load-par-route.mjs <racine-du-depot> <sortie.json>
// First Load JS gzip (niveau 9) par route = rootMainFiles + chunks de page/layouts
// (static/chunks/app/<route>/{page,layout}-*.js) + chunks cités par clientModules du
// page_client-reference-manifest.js (paires [id, chemin]). Chunks dédupliqués.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import vm from "node:vm";
const [root, out] = process.argv.slice(2);
const next = path.join(root, ".next");
const gz = new Map();
const taille = (rel) => {
  if (!gz.has(rel)) {
    const f = path.join(next, rel);
    gz.set(rel, fs.existsSync(f) ? zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length : 0);
  }
  return gz.get(rel);
};
const bm = JSON.parse(fs.readFileSync(path.join(next, "build-manifest.json"), "utf8"));
const racine = bm.rootMainFiles.filter((f) => f.endsWith(".js"));
const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const base = path.join(next, "server", "app");
const res = {};
const propres = (dirRel) => {
  const d = path.join(next, "static/chunks/app", dirRel);
  if (!fs.existsSync(d)) return [];
  return fs
    .readdirSync(d)
    .filter((x) => /^(page|layout|template|error|loading)-.*\.js$/.test(x))
    .map((x) => path.posix.join("static/chunks/app", dirRel, x));
};
for (const f of walk(base).filter((p) => p.endsWith("page_client-reference-manifest.js"))) {
  const s = { globalThis: { __RSC_MANIFEST: {} } };
  vm.runInNewContext(fs.readFileSync(f, "utf8"), s);
  for (const [cle, m] of Object.entries(s.globalThis.__RSC_MANIFEST)) {
    const route = cle.replace(/\/page$/, "") || "/";
    const set = new Set(racine);
    let propre = new Set();
    const segs = route.split("/").filter(Boolean);
    for (let i = 0; i <= segs.length; i++)
      for (const x of propres(segs.slice(0, i).join("/"))) {
        set.add(x);
        propre.add(x);
      }
    for (const c of Object.values(m.clientModules ?? {}))
      for (const x of c.chunks ?? []) if (typeof x === "string" && x.endsWith(".js")) set.add(x);
    let t = 0;
    for (const x of set) t += taille(x);
    res[route] = { ko: +(t / 1024).toFixed(1), chunks: set.size };
  }
}
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log(Object.keys(res).length, "routes");
