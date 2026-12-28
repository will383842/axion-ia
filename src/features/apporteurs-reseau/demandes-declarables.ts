import { prisma } from "@/lib/prisma";

import { signalerErreurReseau } from "./signaler";

type Coordonnees = {
  contactNom?: string | null;
  email?: string | null;
  telephone?: string | null;
};

/** Le masque de « Demandes reçues » a-t-il laissé passer le client ? Sinon, son SIRET se tait aussi. */
export const coordonneesVisibles = (d: Coordonnees): boolean =>
  Boolean(d.contactNom || d.email || d.telephone);

/** Les demandes reçues de CET apporteur qui peuvent pré-remplir une déclaration (EN-B19). */
export async function lireDeclarables(
  apporteurId: string,
  demandes: ReadonlyArray<{ id: string } & Coordonnees> | null,
): Promise<ReadonlySet<string>> {
  const visibles = (demandes ?? []).filter(coordonneesVisibles);
  if (visibles.length === 0) return new Set();
  try {
    const lignes = await prisma.teamMemberDemande.findMany({
      where: {
        id: { in: visibles.map((d) => d.id) },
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
