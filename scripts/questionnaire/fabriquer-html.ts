/**
 * Ligne de commande : définition JSON → questionnaire HTML (PR 1a, 2026-12-18).
 *
 *   pnpm exec tsx scripts/questionnaire/fabriquer-html.ts <entree.json> <sortie.html>
 *
 * Ne touche ni la base, ni le réseau : lit un fichier, en écrit un autre. Code de sortie 1 si la
 * définition est refusée (les fautes sont listées).
 */

import { readFileSync, writeFileSync } from "node:fs";

import { fabriquerHtmlDepuisTexte } from "../../src/features/questionnaire-preaudit/definition/fabriquer-html";

const [entree, sortie] = process.argv.slice(2);
if (entree === undefined || sortie === undefined) {
  console.error("usage : tsx scripts/questionnaire/fabriquer-html.ts <entree.json> <sortie.html>");
  process.exit(2);
}

const r = fabriquerHtmlDepuisTexte(readFileSync(entree, "utf8"));
if (!r.ok) {
  console.error("Définition refusée :");
  for (const e of r.erreurs) console.error(` - ${e}`);
  process.exit(1);
}
writeFileSync(sortie, r.html, "utf8");
console.log(`OK : ${sortie} (${Buffer.byteLength(r.html, "utf8")} octets)`);
