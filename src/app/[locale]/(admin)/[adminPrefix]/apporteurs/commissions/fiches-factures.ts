import * as Sentry from "@sentry/nextjs";

import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { prisma } from "@/lib/prisma";

/**
 * Numéro de facture client → identifiant de sa fiche, pour le lien « Ne pas virer » (recette 99,
 * N1). Lecture seule. Une panne ne casse pas la page : les numéros restent sans lien.
 */
export async function lireFichesDesFactures(
  numeros: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  if (numeros.length === 0) return new Map();
  try {
    const factures = await prisma.factureFormation.findMany({
      where: { numero: { in: [...new Set(numeros)] } },
      select: { id: true, numero: true },
    });
    return new Map(factures.map((f) => [f.numero, f.id]));
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "commissions-liens-factures" },
    });
    return new Map();
  }
}
