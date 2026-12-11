#!/usr/bin/env tsx
/**
 * Rattrapage : donner sa fiche à chaque rendez-vous apporteur (03/12/2026, refondu 07/12/2026).
 *
 * Usage : pnpm tsx scripts/rattrapage-rendez-vous-apporteurs.ts                 (ESSAI par défaut : n'écrit rien)
 *         pnpm tsx scripts/rattrapage-rendez-vous-apporteurs.ts --lot 500       (taille du lot, défaut 500)
 *         pnpm tsx scripts/rattrapage-rendez-vous-apporteurs.ts --appliquer     (ÉCRIT : à lancer après relecture de l'essai)
 *
 * Rattache à la fiche existante (adresse, puis nom unique) ou CRÉE la fiche candidat. Jamais
 * d'écrasement, aucune suppression, aucune fusion, aucun e-mail. Sortie : nombres, et en essai
 * une ligne par RDV (identifiant, décision, motif) — aucun nom, aucune adresse.
 */
import { prisma } from "@/lib/prisma";
import { rattraperRendezVousApporteurs } from "@/features/apporteurs-reseau/rattrapage-rendez-vous";

const LOT_DEFAUT = 500;

function lotDemande(): number {
  const i = process.argv.indexOf("--lot");
  const n = i >= 0 ? Number(process.argv[i + 1]) : LOT_DEFAUT;
  return Number.isInteger(n) && n > 0 ? n : LOT_DEFAUT;
}

async function main(): Promise<void> {
  const essai = !process.argv.includes("--appliquer");
  const b = await rattraperRendezVousApporteurs({ essai, lot: lotDemande() });
  console.log(essai ? "ESSAI (rien n'est écrit)" : "APPLIQUÉ");
  console.log(JSON.stringify(b, null, 2));
}

main()
  .catch((e: unknown) => {
    console.error("rattrapage en échec :", e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
