/**
 * Lot L8-5 — « Aucune indemnité due » (force majeure, par exemple) : décision d'un
 * administrateur sur une mission fermée qui attend.
 *
 *   - l'e-mail retenu qui annonçait l'indemnité est refusé ;
 *   - la mission sort de la liste (marqueur), aucune ligne n'est écrite ;
 *   - s'il y avait un e-mail retenu, sa variante SANS indemnité part à sa place
 *     (étape 4 → 2, 5 → 3), avec les mêmes valeurs. Sans e-mail retenu (lettre
 *     signée, report, session commencée), rien n'est envoyé.
 *
 * Refusé si une indemnité est déjà écrite, ou si la promesse est déjà approuvée.
 */

import { prisma } from "@/lib/prisma";

import { envoyer, type GabaritFormateur, type ResultatEnvoiFormateur } from "../envois";
import {
  MOTIF_AUCUNE_INDEMNITE,
  MOTIF_FERMEE_LETTRE_SIGNEE,
  MOTIF_INDEMNITE_A_DECIDER,
} from "../moteur-mission";

export type IssueAucuneIndemnite =
  | { readonly issue: "refusee" | "deja_ecrite" | "promesse_partie" }
  | { readonly issue: "faite"; readonly envoi: ResultatEnvoiFormateur | "aucun" };

/** Étape retenue (indemnité annoncée) → la même situation sans indemnité. */
const SANS_PROMESSE: Readonly<Record<number, number>> = { 4: 2, 5: 3 };

export async function declarerAucuneIndemnite(d: {
  readonly missionId: string;
  readonly motif: string;
}): Promise<IssueAucuneIndemnite> {
  const enAttente = [MOTIF_FERMEE_LETTRE_SIGNEE, MOTIF_INDEMNITE_A_DECIDER];
  const m = await prisma.missionFormateur.findUnique({
    where: { id: d.missionId },
    select: {
      trainerId: true,
      sessionId: true,
      lettreBlocageMotif: true,
      trainer: { select: { email: true } },
    },
  });
  if (m === null || !enAttente.includes(m.lettreBlocageMotif ?? "")) return { issue: "refusee" };
  const ligne = await prisma.trainerFeeLine.findFirst({
    where: {
      trainerId: m.trainerId,
      sessionId: m.sessionId,
      objet: "indemnite_annulation",
      statut: { not: "annule" },
    },
    select: { id: true },
  });
  if (ligne !== null) return { issue: "deja_ecrite" };

  const gardes = (
    await prisma.emailOutbox.findMany({
      where: {
        jobId: {
          in: [
            `formateur-mission-retiree-${d.missionId}`,
            `formateur-formation-annulee-${d.missionId}`,
          ],
        },
      },
      select: { id: true, template: true, statut: true, payload: true },
    })
  ).flatMap((e) => {
    const payload = (e.payload ?? {}) as Record<string, unknown>;
    const etape = SANS_PROMESSE[payload.etape as number];
    return etape === undefined ? [] : [{ ...e, payload: { ...payload, etape } }];
  });
  if (gardes.some((e) => e.statut === "approuve" || e.statut === "envoye")) {
    return { issue: "promesse_partie" };
  }
  for (const e of gardes.filter((x) => x.statut === "a_valider")) {
    const refus = await prisma.emailOutbox.updateMany({
      where: { id: e.id, statut: "a_valider" },
      data: {
        statut: "refuse",
        refuseAt: new Date(),
        refuseMotif: `Aucune indemnité due : ${d.motif}`.slice(0, 1000),
      },
    });
    if (refus.count !== 1) return { issue: "promesse_partie" };
  }
  const sortie = await prisma.missionFormateur.updateMany({
    where: { id: d.missionId, lettreBlocageMotif: { in: enAttente } },
    data: { lettreBlocageMotif: MOTIF_AUCUNE_INDEMNITE },
  });
  if (sortie.count !== 1) return { issue: "refusee" };

  const garde = gardes[0];
  if (garde === undefined) return { issue: "faite", envoi: "aucun" };
  const envoi = await envoyer({
    gabarit: garde.template as GabaritFormateur,
    destinataire: m.trainer.email,
    entityType: "Trainer",
    entityId: m.trainerId,
    jobId: `${garde.template}-${d.missionId}-sans-indemnite`,
    payload: garde.payload,
  });
  return { issue: "faite", envoi };
}
