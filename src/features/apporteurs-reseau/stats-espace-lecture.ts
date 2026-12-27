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
import { assemblerStats, debutDeRequete, type StatsEspaceVue } from "./stats-espace";

export const BORNE_STATS = 1000;

export async function lireStatsEspace(
  apporteurId: string,
  maintenant: Date,
  periode: number,
  /** `sansNonMontrees` : écarte les présentations que la liste de l'apporteur ne montre pas. */
  options: { readonly sansNonMontrees?: boolean } = {},
): Promise<StatsEspaceVue> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    return assemblerStats(apporteurId, maintenant, periode, [], [], [], false);
  }

  const debut = debutDeRequete(maintenant, periode);

  const presentations = await prisma.presentationEntreprise.findMany({
    where: {
      apporteurId,
      recueAt: { gte: debut },
      ...(options.sansNonMontrees ? { statut: { not: "dementie" as const } } : {}),
    },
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
      releveMois: true,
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

export async function lireProchainRendezVous(
  apporteurId: string,
  maintenant: Date,
): Promise<{ denomination: string; le: Date } | null> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return null;

  // Liste COMPLÈTE des présentations de cet apporteur (aucun `take`) : le prochain rendez-vous
  // ne doit pas dépendre d'un sous-ensemble arbitraire. Le filtre par `presentationId` ci-dessous
  // est donc exhaustif, et le cloisonnement reste prouvé par la requête filtrée sur `apporteurId`.
  const presentations = await prisma.presentationEntreprise.findMany({
    where: { apporteurId, statut: { in: ["reservee", "confirmee"] } },
    orderBy: { recueAt: "desc" },
    select: { id: true, denomination: true },
  });
  const ids = presentations.map((p) => p.id);
  if (ids.length === 0) return null;

  try {
    const reservation = await prisma.presentationReservation.findFirst({
      where: {
        presentationId: { in: ids },
        rendezVousAt: { gt: maintenant },
        valideeAt: null,
        echueAt: null,
      },
      orderBy: { rendezVousAt: "asc" },
      select: { presentationId: true, rendezVousAt: true },
    });
    if (!reservation || reservation.rendezVousAt === null) return null;
    const le = reservation.rendezVousAt;

    // La dénomination vient de la liste déjà lue : jamais d'une autre requête.
    const presentation = presentations.find((p) => p.id === reservation.presentationId);
    if (!presentation) return null;
    return { denomination: presentation.denomination, le };
  } catch (err) {
    // Table absente : aucun rendez-vous à annoncer.
    if (!tableAbsente(err)) throw err;
    return null;
  }
}
