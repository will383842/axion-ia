// « Retenus sans fiche » : les rendez-vous apporteur marqués « Retenu » qui n'ont AUCUNE fiche
// candidat (PLAN-FICHE-MANQUANTE § 4, 2026-12-07).
//
// La liste « À envoyer » ne lit que les fiches (`submissions`) ; la décision « Retenu » vit sur le
// rendez-vous. Un retenu sans fiche (homonymes, fiche suspecte, adresse jamais confirmée…) était donc
// invisible. Ce filet le rend visible, avec le bouton « Créer la fiche et préparer le contrat ».
// Après le rattrapage (`assurerFicheApporteur`), ce bloc doit être vide ou presque.
//
// Lecture seule. Module serveur NON `"use server"` : l'appelant a établi la session.

import { prisma } from "@/lib/prisma";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";
import { estRendezVousApporteur } from "@/server/calendly/appel-apporteur";

export interface RetenuSansFiche {
  readonly eventId: string;
  /** Pour l'AFFICHAGE console seulement (colonne `inviteeName`), jamais une décision. */
  readonly nomAffiche: string | null;
  readonly debut: Date | null;
  readonly retenuLe: Date;
  readonly source: string;
}

const PLAFOND = 50;

export async function lireRetenusSansFiche(): Promise<RetenuSansFiche[]> {
  const lignes = await prisma.calendlyEvent.findMany({
    where: {
      linkedSubmissionId: null,
      linkedJobApplicationId: null,
      status: { not: "canceled" },
      suivi: { is: { decision: "retenu" } },
      // `OR [null, différent]` : un `NOT` écarterait aussi les noms NULL.
      OR: [{ inviteeName: null }, { inviteeName: { not: ERASED_PLACEHOLDER } }],
    },
    orderBy: { capturedAt: "asc" },
    take: PLAFOND,
    select: {
      id: true,
      eventTypeName: true,
      typeRendezVous: true,
      inviteeName: true,
      startTime: true,
      source: true,
      suivi: { select: { renseigneLe: true } },
    },
  });
  return lignes
    .filter((l) => estRendezVousApporteur(l))
    .map((l) => ({
      eventId: l.id,
      nomAffiche: l.inviteeName,
      debut: l.startTime,
      retenuLe: l.suivi?.renseigneLe ?? l.startTime ?? new Date(0),
      source: l.source,
    }));
}
