/**
 * Génère `src/server/realisations-concretes/donnees.generated.ts` depuis un dossier de lots.
 * Usage : pnpm tsx scripts/realisations-concretes/generer-donnees.ts <dossier>
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  analyserLot,
  validerRealisations,
} from "../../src/server/realisations-concretes/analyse-lots";
import type { RealisationConcrete } from "../../src/server/realisations-concretes/types";

const numero = (nom: string) => Number(/lot-(\d+)/i.exec(nom)?.[1] ?? 0);

function main(): number {
  const dossier = process.argv[2];
  if (!dossier) {
    console.error("Usage : generer-donnees.ts <dossier>");
    return 1;
  }
  const fichiers = readdirSync(dossier)
    .filter((f) => /^lot-\d+.*\.md$/i.test(f))
    .sort((a, b) => numero(a) - numero(b));
  const toutes: RealisationConcrete[] = [];
  for (const f of fichiers) toutes.push(...analyserLot(f, readFileSync(join(dossier, f), "utf8")));
  const erreurs = validerRealisations(toutes);
  if (erreurs.length > 0) {
    for (const e of erreurs) console.error(`${e.id} : ${e.message}`);
    return 1;
  }
  const sortie = resolve(process.cwd(), "src/server/realisations-concretes/donnees.generated.ts");
  writeFileSync(
    sortie,
    `// fichier généré, ne pas modifier à la main (scripts/realisations-concretes/generer-donnees.ts)\n/* eslint-disable */\nimport type { RealisationConcrete } from "./types";\n\nexport const REALISATIONS: ReadonlyArray<RealisationConcrete> = ${JSON.stringify(toutes, null, 2)};\n`,
  );
  console.log(`${toutes.length} fiches écrites dans ${sortie}`);
  return 0;
}

process.exit(main());
