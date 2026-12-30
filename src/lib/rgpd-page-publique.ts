// « Cette personne a-t-elle une page publique en ligne ? » : lu à une demande d'effacement (l'alerte le dit) et à
// l'effacement fait à la main (la page est retirée). Lecture seule.
import { prisma } from "@/lib/prisma";

/** La fiche de console qui porte le geste de retrait. */
export interface PagePubliqueEnLigne {
  /** `TeamMember` : « Dépublier ». `ApporteurReseau` : « Retirer la page et couper les demandes » (page provisoire). */
  readonly type: "TeamMember" | "ApporteurReseau";
  readonly id: string;
}

export async function pagePubliqueEnLigne(qui: {
  readonly emailHash: string;
  readonly apporteurId?: string | null;
}): Promise<PagePubliqueEnLigne | null> {
  const m = await prisma.teamMember.findFirst({
    where: {
      AND: [
        {
          OR: [
            { contactEmailHash: qui.emailHash },
            ...(qui.apporteurId ? [{ apporteurReseauId: qui.apporteurId }] : []),
          ],
        },
        { OR: [{ status: "publie" }, { provisoireEnLigneAt: { not: null } }] },
      ],
    },
    select: { id: true, status: true, apporteurReseauId: true },
  });
  if (!m) return null;
  return m.status !== "publie" && m.apporteurReseauId
    ? { type: "ApporteurReseau", id: m.apporteurReseauId }
    : { type: "TeamMember", id: m.id };
}
