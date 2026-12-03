#!/usr/bin/env tsx
/**
 * Rattrapage : relier chaque apporteur à son rendez-vous Calendly (03/12/2026).
 *
 * Usage : pnpm tsx scripts/rattrapage-rendez-vous-apporteurs.ts --essai   (compte, n'écrit rien)
 *         pnpm tsx scripts/rattrapage-rendez-vous-apporteurs.ts           (écrit)
 *
 * Ne rattache qu'à une fiche EXISTANTE, jamais d'écrasement, aucun e-mail. Sortie : nombres seulement.
 */
import { prisma } from "@/lib/prisma";
import { rattraperRendezVousApporteurs } from "@/features/apporteurs-reseau/rattrapage-rendez-vous";

async function main(): Promise<void> {
  const essai = process.argv.includes("--essai");
  const b = await rattraperRendezVousApporteurs({ essai });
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
