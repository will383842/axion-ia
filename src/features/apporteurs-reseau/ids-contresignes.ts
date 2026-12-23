/**
 * Fiche CRM6 — les IDENTIFIANTS des apporteurs contresignés, rien d'autre.
 *
 * Hors de `crm-sync` : la synchro CRM ne lit pas le dossier client (PA-12). Ne pas élargir le
 * `select`. Filtre identique à `preparer()` dans `crm-sync/reseau-apporteur.ts`.
 */

import { prisma } from "@/lib/prisma";

export async function lireIdsContresignes(): Promise<string[]> {
  const lignes = await prisma.apporteurReseau.findMany({
    where: {
      signeParSocieteAt: { not: null },
      contratSigneCle: { not: null },
      statut: { in: ["signe", "resilie"] },
    },
    select: { id: true },
  });
  return lignes.map((a) => a.id);
}
