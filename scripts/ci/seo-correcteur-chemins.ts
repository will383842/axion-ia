/**
 * O5-r : refuse une PR du correcteur qui touche un chemin interdit.
 * Usage : `git diff --no-renames --name-only origin/main... | node --import tsx scripts/ci/seo-correcteur-chemins.ts`
 */
import { readFileSync } from "node:fs";

import { cheminsInterdits } from "../../src/server/seo-pilotage/correcteur/garde";

const fichiers = readFileSync(0, "utf8").split("\n").filter(Boolean);
const refus = cheminsInterdits(fichiers);
if (fichiers.length === 0 || refus.length > 0) {
  console.error(
    fichiers.length === 0 ? "Aucun fichier lu : refus." : `Chemins interdits : ${refus.join(", ")}`,
  );
  process.exit(1);
}
console.log(`${fichiers.length} fichier(s), tous permis.`);
