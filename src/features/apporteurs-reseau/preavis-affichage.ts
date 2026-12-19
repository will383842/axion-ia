// IMP-24 : l'état « en préavis » (article 11.1), affiché dans la fiche, la liste et l'espace.
// Lecture seule : rien n'est écrit ici, aucune colonne n'est ajoutée (la table `apporteur_resiliation`
// porte déjà la date d'effet ; le dernier jour du contrat est la veille). `resiliation.ts` y est modifié seulement pour calculer une fois le dernier jour (dernierJourLe et dernierJourCourt).

import { prisma } from "@/lib/prisma";

export {
  LIBELLE_EN_PREAVIS,
  PHRASE_ESPACE_OUVERT,
  PREAVIS_JOURS_AFFICHE,
  dernierJourCourtDepuisEffet,
  estEnPreavis,
  jourCourtParis,
  phraseFinDeContrat,
} from "./preavis-textes";
import { dernierJourCourtDepuisEffet, estEnPreavis } from "./preavis-textes";

/** Les apporteurs de la liste qui sont en préavis, avec leur dernier jour (JJ/MM/AAAA). Jamais d'exception. */
export async function lirePreavisDesApporteurs(
  ids: readonly string[],
): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  try {
    // La fiche n'affiche le préavis que pour un contrat signé : la liste se limite aux mêmes apporteurs
    // (pas de relation Prisma sur la table de résiliation, d'où une première lecture des signés).
    const signes = await prisma.apporteurReseau.findMany({
      where: { id: { in: [...ids] }, statut: "signe" },
      select: { id: true },
    });
    if (signes.length === 0) return {};
    const lignes = await prisma.apporteurResiliation.findMany({
      where: {
        apporteurId: { in: signes.map((a) => a.id) },
        executeeAt: null,
        fondement: "11.1",
      },
      select: { apporteurId: true, effetLe: true, fondement: true, executeeAt: true },
    });
    const sortie: Record<string, string> = {};
    for (const l of lignes)
      if (estEnPreavis(l)) sortie[l.apporteurId] = dernierJourCourtDepuisEffet(l.effetLe);
    return sortie;
  } catch {
    // Information d'affichage : une lecture qui échoue (table absente, base injoignable) ne casse jamais la liste.
    return {};
  }
}
