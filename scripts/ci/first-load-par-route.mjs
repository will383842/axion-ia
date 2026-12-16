#!/usr/bin/env node
/**
 * First Load JS gzippé PAR ROUTE de l'espace apporteur V10 et de la console
 * (ADR 0084). INFORMATIF : sort toujours 0, n'est branché sur aucune gate
 * (« seuil aligné d'abord, blocage ensuite »).
 *
 * Usage : node scripts/ci/first-load-par-route.mjs [dossier-du-build=.] [--json]
 * Source : .next/server/app/**\/page_client-reference-manifest.js (entryJSFiles :
 * page + layouts) + rootMainFiles de .next/build-manifest.json — même méthode que
 * mesure-poids-routes.mjs (Next 16 ne produit plus app-build-manifest.json).
 * Chunks dédupliqués par route. Des octets : une passe suffit.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

export const PLAFOND_ESPACE_KO = 75;
export const PLAFOND_APPEL_KO = 110;

/** Plafond visé (ADR 0084) pour une route, ou null si hors périmètre. */
export function plafondDeRoute(route) {
  if (route === "/appel" || route.endsWith("/appel")) return PLAFOND_APPEL_KO;
  if (route.startsWith("/apporteur")) return PLAFOND_ESPACE_KO;
  if (/\/\[adminPrefix\]\/apporteurs(\/|$)/.test(route)) return PLAFOND_ESPACE_KO;
  return null;
}

const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

/** Retourne [{ route, ko, chunks, plafond }] triées, pour les routes du périmètre. */
export function mesurer(dossierBuild) {
  const next = path.join(dossierBuild, ".next");
  const gz = new Map();
  const taille = (rel) => {
    if (!gz.has(rel)) {
      const f = path.join(next, rel);
      gz.set(rel, fs.existsSync(f) ? zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length : 0);
    }
    return gz.get(rel);
  };
  let racine = [];
  try {
    const bm = JSON.parse(fs.readFileSync(path.join(next, "build-manifest.json"), "utf8"));
    racine = (bm.rootMainFiles ?? []).filter((f) => f.endsWith(".js"));
  } catch {
    /* racine vide : signalé par l'appelant via le tableau */
  }
  const base = path.join(next, "server", "app");
  const lignes = [];
  if (!fs.existsSync(base)) return lignes;
  for (const f of walk(base).filter((p) => p.endsWith("page_client-reference-manifest.js"))) {
    const sandbox = { globalThis: { __RSC_MANIFEST: {} } };
    vm.runInNewContext(fs.readFileSync(f, "utf8"), sandbox);
    for (const [cle, m] of Object.entries(sandbox.globalThis.__RSC_MANIFEST)) {
      const route = cle.replace(/\/page$/, "") || "/";
      const plafond = plafondDeRoute(route);
      if (plafond === null) continue;
      const fichiers = new Set(racine);
      for (const liste of Object.values(m.entryJSFiles ?? {}))
        for (const x of liste) if (x.endsWith(".js")) fichiers.add(x);
      let total = 0;
      let absents = 0;
      for (const x of fichiers) {
        total += taille(x);
        if (!fs.existsSync(path.join(next, x))) absents++;
      }
      lignes.push({
        route,
        ko: +(total / 1024).toFixed(1),
        chunks: fichiers.size,
        absents,
        plafond,
      });
    }
  }
  return lignes.sort((a, b) => a.route.localeCompare(b.route));
}

export function formater(lignes) {
  const l = ["route | Ko gz | plafond | état", "--- | --- | --- | ---"];
  for (const r of lignes)
    l.push(
      `${r.route} | ${r.ko} | ${r.plafond} | ${r.ko > r.plafond ? "au-dessus (info)" : "ok"}${r.absents ? ` | ${r.absents} chunk(s) absent(s) : mesure sous-estimée` : ""}`,
    );
  return l.join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--")) ?? ".";
  const lignes = mesurer(dir);
  if (!lignes.length)
    console.error("Aucune route mesurée : build absent ou manifestes introuvables.");
  console.log(args.includes("--json") ? JSON.stringify(lignes, null, 1) : formater(lignes));
  // stderr : la sortie --json reste du JSON valide.
  console.error("\nInformatif : non bloquant (ADR 0084, mesure avant blocage).");
}
