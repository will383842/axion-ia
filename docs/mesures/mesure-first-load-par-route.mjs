#!/usr/bin/env node
// Usage : node mesure-first-load-par-route.mjs <racine-du-depot> <sortie.json>
//         node mesure-first-load-par-route.mjs --html <url> [<url>...]
// Mode --html : récupère le HTML de chaque URL, relève les <script src="/_next/static/chunks/...">,
// télécharge chaque fichier et additionne la taille gzip (niveau 9) : JS réellement servi.
// Les <script nomodule> sont exclus ; les scripts async/defer sont comptés dans le total ET affichés à part.
// First Load JS gzip (niveau 9) par route = rootMainFiles + chunks de page/layouts
// (static/chunks/app/<route>/{page,layout}-*.js) + chunks cités par clientModules du
// page_client-reference-manifest.js (paires [id, chemin]). Chunks dédupliqués.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

/**
 * Extrait les scripts `/_next/static/chunks/` d'un HTML (fonction pure).
 * @returns {{ chemins: string[], nomodule: string[], asyncDefer: string[] }}
 *   chemins : scripts comptés (nomodule exclus, dédupliqués) ; asyncDefer : sous-ensemble async/defer.
 */
export function extraireScripts(html) {
  const chemins = new Set();
  const nomodule = new Set();
  const asyncDefer = new Set();
  for (const m of html.matchAll(/<script\b([^>]*)>/g)) {
    const attrs = m[1];
    const src = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attrs);
    const chemin = (src?.[1] ?? src?.[2] ?? "").replaceAll("&amp;", "&");
    if (!chemin.includes("/_next/static/chunks/")) continue;
    if (/(^|\s)nomodule(\s|=|$)/.test(attrs)) {
      nomodule.add(chemin);
      continue;
    }
    chemins.add(chemin);
    if (/(^|\s)(async|defer)(\s|=|$)/.test(attrs)) asyncDefer.add(chemin);
  }
  return { chemins: [...chemins], nomodule: [...nomodule], asyncDefer: [...asyncDefer] };
}

async function recuperer(url) {
  const r = await fetch(url, { headers: { "accept-encoding": "identity" } });
  if (!r.ok) throw new Error(`Échec HTTP ${r.status} pour ${url}`);
  return r;
}

async function mesurerHtml(urls) {
  const cacheGz = new Map();
  for (const url of urls) {
    const origine = new URL(url).origin;
    const rPage = await recuperer(url);
    const { chemins, nomodule, asyncDefer } = extraireScripts(await rPage.text());
    let total = 0;
    let totalAsync = 0;
    for (const c of chemins) {
      if (!cacheGz.has(c)) {
        const r = await recuperer(new URL(c, origine));
        cacheGz.set(c, zlib.gzipSync(Buffer.from(await r.arrayBuffer()), { level: 9 }).length);
      }
      total += cacheGz.get(c);
      if (asyncDefer.includes(c)) totalAsync += cacheGz.get(c);
    }
    console.log(
      `${url}\tHTTP ${rPage.status}\t${(total / 1024).toFixed(1)} Ko gz\t${chemins.length} scripts` +
        `\tdont async/defer : ${asyncDefer.length} (${(totalAsync / 1024).toFixed(1)} Ko gz)` +
        `\tnomodule exclus : ${nomodule.length}`,
    );
  }
}

async function main(args) {
  if (args[0] === "--html") {
    const urls = args.slice(1);
    if (urls.length === 0) {
      console.error("Usage : --html <url> [<url>...]");
      process.exit(1);
    }
    await mesurerHtml(urls);
    return;
  }
  const [root, out] = args;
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
  // Dossiers parents : layout|template|error|loading ; `page` seulement au dernier niveau.
  const propres = (dirRel, dernier) => {
    const d = path.join(next, "static/chunks/app", dirRel);
    if (!fs.existsSync(d)) return [];
    return fs
      .readdirSync(d)
      .filter((x) =>
        (dernier
          ? /^(page|layout|template|error|loading)-.*\.js$/
          : /^(layout|template|error|loading)-.*\.js$/
        ).test(x),
      )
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
        for (const x of propres(segs.slice(0, i).join("/"), i === segs.length)) {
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
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main(process.argv.slice(2));
}
