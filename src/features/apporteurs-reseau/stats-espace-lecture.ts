/**
 * Réseau d'apporteurs — la LECTURE cloisonnée des statistiques de l'espace apporteur.
 *
 * RÈGLES (lecture seule, aucune écriture) :
 *   · chaque requête porte `apporteurId` dans son `where`, sauf `PresentationReservation` qui n'a
 *     pas de colonne apporteur et se lit par `presentationId` parmi les présentations de CET
 *     apporteur (provenance prouvée par la première requête) ;
 *   · colonnes ÉNUMÉRÉES : aucun prix client, aucune coordonnée, aucune donnée d'un autre
 *     apporteur ;
 *   · table de réservation absente (P2021) : on continue avec une liste vide, toute autre erreur
 *     remonte ; aucune requête si la liste d'identifiants est vide.
 *
 * Pas de `noStore` ni de cache : les pages qui appellent ce module sont `force-dynamic`.
 */
import "server-only";

import { prisma } from "@/lib/prisma";

import { tableAbsente } from "./reservation-presentation";
import {
  assemblerStats,
  debutDeRequete,
  type PeriodeMois,
  type StatsEspaceVue,
} from "./stats-espace";

export const BORNE_STATS = 1000;

export async function lireStatsEspace(
  apporteurId: string,
  maintenant: Date,
  periode: PeriodeMois,
): Promise<StatsEspaceVue> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    return assemblerStats(apporteurId, maintenant, periode, [], [], [], false);
  }

  const debut = debutDeRequete(maintenant, periode);

  const presentations = await prisma.presentationEntreprise.findMany({
    where: { apporteurId, recueAt: { gte: debut } },
    select: { id: true, recueAt: true, statut: true, confirmeeAt: true },
    orderBy: { recueAt: "desc" },
    take: BORNE_STATS + 1,
  });
  const tronquePresentations = presentations.length > BORNE_STATS;
  const mesPresentations = presentations.slice(0, BORNE_STATS);
  const ids = mesPresentations.map((p) => p.id);

  let reservations: Array<{ presentationId: string; valideeAt: Date | null }> = [];
  if (ids.length > 0) {
    try {
      reservations = await prisma.presentationReservation.findMany({
        where: { presentationId: { in: ids } },
        select: { presentationId: true, valideeAt: true },
      });
    } catch (err) {
      // Migration pas encore passée (table absente) : la page reste lisible.
      if (!tableAbsente(err)) throw err;
    }
  }

  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      apporteurId,
      OR: ids.length
        ? [{ verseeAt: { gte: debut } }, { presentationId: { in: ids } }]
        : [{ verseeAt: { gte: debut } }],
    },
    select: {
      presentationId: true,
      parrainage: true,
      activite: true,
      palier: true,
      montantCents: true,
      statut: true,
      verseeAt: true,
      presentation: { select: { apporteurId: true } },
    },
    take: BORNE_STATS + 1,
  });
  const tronque = tronquePresentations || commissions.length > BORNE_STATS;
  const mesCommissions = commissions.slice(0, BORNE_STATS);

  return assemblerStats(
    apporteurId,
    maintenant,
    periode,
    mesPresentations,
    reservations,
    mesCommissions.map(({ presentation, ...c }) => ({
      ...c,
      presentationApporteurId: presentation?.apporteurId ?? null,
    })),
    tronque,
  );
}
