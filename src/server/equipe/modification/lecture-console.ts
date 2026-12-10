/**
 * Console « À valider » (lot 7) : les modifications demandées pour des pages EN LIGNE et prêtes à valider. Lecture
 * seule. Pour chaque section visée : le texte actuellement en ligne et le texte proposé, côte à côte.
 */
import { prisma } from "@/lib/prisma";
import { questionsEnvoyeesAuModele } from "@/server/content-gen/pages-collaborateurs/questions-envoyees";
import { lireTextesEnVigueur } from "@/server/equipe/textes/lecture";

import {
  LIBELLES_NATURE,
  MOTIF_MODIFICATION,
  ORIGINE_MODIFICATION_PAGE,
  SECTION_DEMANDE_MODIFICATION,
  constatsModification,
} from "./bornes";

export interface ModificationAffichee {
  readonly chefId: string;
  readonly memberId: string;
  readonly prenom: string;
  readonly nature: string;
  readonly demande: string;
  readonly sections: ReadonlyArray<{
    readonly id: string;
    readonly libelle: string;
    readonly actuel: string;
    readonly propose: string;
  }>;
}

export async function lireModificationsEnAttente(
  db: typeof prisma = prisma,
): Promise<ModificationAffichee[]> {
  const lignes = await db.teamPageAmelioration.findMany({
    where: {
      nature: "chef",
      origineDemande: ORIGINE_MODIFICATION_PAGE,
      etat: "terminee",
      motif: MOTIF_MODIFICATION.prete,
    },
    orderBy: { creeLe: "asc" },
    take: 20,
    select: {
      id: true,
      memberId: true,
      constats: true,
      member: { select: { firstName: true, status: true } },
    },
  });
  const libelles = new Map(questionsEnvoyeesAuModele().map((q) => [q.id, q.libelle] as const));
  const sortie: ModificationAffichee[] = [];
  for (const l of lignes) {
    if (l.member.status !== "publie") continue;
    const c = constatsModification(l.constats);
    const vigueur = await lireTextesEnVigueur(l.memberId, db);
    const propositions = await db.teamMemberTexte.findMany({
      where: { id: { in: c.propositions }, memberId: l.memberId, statut: "proposition" },
      orderBy: { creeLe: "desc" },
      select: { section: true, texte: true },
    });
    const demande = c.demandeId
      ? await db.teamMemberTexte.findFirst({
          where: { id: c.demandeId, memberId: l.memberId, section: SECTION_DEMANDE_MODIFICATION },
          select: { texte: true },
        })
      : null;
    const sections = c.sections.flatMap((id) => {
      const p = propositions.find((x) => x.section === id);
      return p
        ? [
            {
              id,
              libelle: libelles.get(id) ?? id,
              actuel: vigueur[id]?.texte ?? "",
              propose: p.texte,
            },
          ]
        : [];
    });
    if (sections.length === 0) continue;
    sortie.push({
      chefId: l.id,
      memberId: l.memberId,
      prenom: l.member.firstName,
      nature: c.nature ? LIBELLES_NATURE[c.nature] : "",
      demande: demande?.texte ?? "",
      sections,
    });
  }
  return sortie;
}
