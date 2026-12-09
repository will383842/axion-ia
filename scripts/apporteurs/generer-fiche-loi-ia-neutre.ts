/**
 * Écrit en LOCAL le PDF de la fiche Loi IA neutre (même gabarit que S04, sans nom d'apporteur).
 * Ne touche ni R2 ni la base. Ensuite : relire, puis `deposer-document-joint.ts fiche-loi-ia <fichier> --appliquer`.
 *
 *   pnpm tsx scripts/apporteurs/generer-fiche-loi-ia-neutre.ts ./Fiche-Loi-IA-Axion-IA.pdf
 */
import { writeFileSync } from "node:fs";

import { genererFicheLoiIaNeutre } from "@/features/apporteurs-reseau/supports/fiche-loi-ia-neutre-pdf";

async function main(): Promise<void> {
  const sortie = process.argv[2] ?? "./Fiche-Loi-IA-Axion-IA.pdf";
  writeFileSync(sortie, await genererFicheLoiIaNeutre());
  console.log(`Écrit : ${sortie} (à relire avant tout dépôt).`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
