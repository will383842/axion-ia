#!/usr/bin/env node
/**
 * Le contrôle des pages de recrutement d'apporteurs en ligne de commande (même moteur que le test bloquant).
 *   node scripts/pages-apporteurs/controle.mjs
 * Code de sortie 1 s'il y a une erreur. La colonne « Ouverture » dit ce qui empêche encore d'ouvrir une page.
 */
import { spawnSync } from "node:child_process";
import { createRequire, registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const RACINE = fileURLToPath(new URL("../..", import.meta.url));

// Les modules TypeScript se chargent avec `tsx` : on se relance avec lui.
if (!process.env["AA_CONTROLE"]) {
  const r = spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(import.meta.url)], {
    cwd: RACINE,
    stdio: "inherit",
    env: { ...process.env, AA_CONTROLE: "1" },
  });
  process.exit(r.status ?? 1);
}

// `server-only` (publication des cas concrets) n'existe que dans Next : même bouchon que Vitest.
const bouchon = new URL("../../vitest.server-only-stub.ts", import.meta.url).href;
registerHooks({
  resolve: (nom, contexte, suite) =>
    nom === "server-only" ? { url: bouchon, shortCircuit: true } : suite(nom, contexte),
});

// Le chargeur des cas concrets appelle `require` (fourni par le bundler du site) : on le fournit, ancré chez lui.
globalThis.require = createRequire(
  new URL("../../src/lib/cas-concrets/chargeur.ts", import.meta.url),
);

const { readFileSync, readdirSync } = await import("node:fs");
const { join } = await import("node:path");
const { controler, tableau } = await import("../../src/features/pages-apporteurs/controle.ts");
const { casPublieParSlug, estPublie } = await import("../../src/lib/cas-concrets/publication.ts");

const dossier = join(RACINE, "src/features/pages-apporteurs/contenus");
const entrees = readdirSync(dossier)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => ({
    slug: f.slice(0, -5),
    brut: JSON.parse(readFileSync(join(dossier, f), "utf8")),
  }));
const rapports = controler(entrees, {
  racine: RACINE,
  casPublie: (x) => casPublieParSlug(x)?.id ?? (estPublie(x) ? x : null),
});
console.log(tableau(rapports));
for (const r of rapports)
  for (const a of r.avertissements) console.log(`AVERTISSEMENT ${r.slug} : ${a}`);
for (const r of rapports) for (const e of r.erreurs) console.log(`ERREUR ${r.slug} : ${e}`);
process.exit(rapports.some((r) => r.erreurs.length > 0) ? 1 : 0);
