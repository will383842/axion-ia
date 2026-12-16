/**
 * P-autonomie-4 : valide la sortie de l'extracteur `seo-extracteur` (R13) avant de la transmettre
 * aux rôles qui écrivent. Usage : `pnpm exec tsx scripts/seo-equipe/valider-extraction.ts <fichier.json>`.
 * Code 0 et JSON normalisé sur la sortie standard si valide ; code 1 et chemins des champs fautifs
 * (jamais leur valeur, qui est un texte de tiers) sinon.
 */
import { readFileSync } from "node:fs";
import { lireExtractionTexte } from "../../src/server/seo-pilotage/equipe/contenu-non-fiable";

const fichier = process.argv[2];
if (!fichier) {
  console.error("usage : valider-extraction.ts <fichier.json>");
  process.exit(1);
}
const r = lireExtractionTexte(readFileSync(fichier, "utf8"));
if (!r.ok) {
  console.error(`extraction refusée : ${r.erreurs.length} défaut(s)`);
  for (const e of r.erreurs.slice(0, 20)) console.error(`- ${e}`);
  process.exit(1);
}
process.stdout.write(`${JSON.stringify(r.extraction)}\n`);
