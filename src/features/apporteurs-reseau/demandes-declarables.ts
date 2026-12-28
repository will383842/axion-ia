import { prisma } from "@/lib/prisma";

import { signalerErreurReseau } from "./signaler";

/** Les demandes reçues de CET apporteur qui peuvent pré-remplir une déclaration (EN-B19). */
export async function lireDeclarables(
  apporteurId: string,
  demandes: ReadonlyArray<{ id: string }> | null,
): Promise<ReadonlySet<string>> {
  if (!demandes?.length) return new Set();
  try {
    const lignes = await prisma.teamMemberDemande.findMany({
      where: {
        id: { in: demandes.map((d) => d.id) },
        apporteurId,
        presentationId: null,
        siret: { not: null },
      },
      select: { id: true },
    });
    return new Set(lignes.map((l) => l.id));
  } catch (e) {
    signalerErreurReseau("déclarer : demandes déclarables illisibles", e);
    return new Set();
  }
}
