/**
 * Lot L8-5 — « Aucune indemnité due » (force majeure, par exemple) : décision d'un
 * administrateur sur une mission fermée qui attend.
 *
 *   - sous le verrou du formateur (le même que l'écriture de l'indemnité) : refus de
 *     l'e-mail retenu, motif au journal et marqueur, dans UNE transaction ;
 *   - aucune ligne n'est écrite ;
 *   - ensuite, s'il y avait un e-mail retenu, sa variante SANS indemnité part à sa
 *     place (étape 4 → 2, 5 → 3). Un second clic la renvoie si elle n'est pas partie,
 *     jamais deux fois. Sans e-mail retenu, rien n'est envoyé.
 *
 * Refusé si une indemnité est déjà écrite, ou si la promesse est déjà approuvée.
 */

import { prisma } from "@/lib/prisma";
import { journaliser } from "@/server/journal/journaliser";
import {
  DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION,
  prendreVerrousRemuneration,
} from "@/server/qualiopi/remuneration/verrou-remuneration";

import {
  MOTIF_AUCUNE_INDEMNITE,
  MOTIF_FERMEE_LETTRE_SIGNEE,
  MOTIF_INDEMNITE_A_DECIDER,
} from "../moteur-mission";
import { remettreEmailIndemnite, type EnvoiUneFois } from "./emails-indemnite";

export type IssueAucuneIndemnite =
  | { readonly issue: "refusee" | "deja_ecrite" | "promesse_partie" }
  | { readonly issue: "faite"; readonly envoi: EnvoiUneFois | "aucun" };

class PromessePartie extends Error {}

export async function declarerAucuneIndemnite(d: {
  readonly missionId: string;
  readonly motif: string;
  readonly auteurId: string;
}): Promise<IssueAucuneIndemnite> {
  const enAttente = [MOTIF_FERMEE_LETTRE_SIGNEE, MOTIF_INDEMNITE_A_DECIDER];
  const m = await prisma.missionFormateur.findUnique({
    where: { id: d.missionId },
    select: { trainerId: true, sessionId: true },
  });
  if (m === null) return { issue: "refusee" };
  let decision: "faite" | "refusee" | "deja_ecrite" | "promesse_partie";
  try {
    decision = await prisma.$transaction(async (tx) => {
      await prendreVerrousRemuneration(tx, { periodes: [], trainerIds: [m.trainerId] });
      const relue = await tx.missionFormateur.findUnique({
        where: { id: d.missionId },
        select: { lettreBlocageMotif: true },
      });
      // Déjà décidée « aucune » : il ne reste que l'e-mail à renvoyer, s'il manque.
      if (relue?.lettreBlocageMotif === MOTIF_AUCUNE_INDEMNITE) return "faite";
      if (!enAttente.includes(relue?.lettreBlocageMotif ?? "")) return "refusee";
      const ligne = await tx.trainerFeeLine.findFirst({
        where: {
          trainerId: m.trainerId,
          sessionId: m.sessionId,
          objet: "indemnite_annulation",
          statut: { not: "annule" },
        },
        select: { id: true },
      });
      if (ligne !== null) return "deja_ecrite";
      const gardes = (
        await tx.emailOutbox.findMany({
          where: {
            jobId: {
              in: [
                `formateur-mission-retiree-${d.missionId}`,
                `formateur-formation-annulee-${d.missionId}`,
              ],
            },
          },
          select: { id: true, statut: true, payload: true },
        })
      ).filter((e) => [4, 5].includes((e.payload as { etape?: number } | null)?.etape ?? 0));
      if (gardes.some((e) => e.statut === "approuve" || e.statut === "envoye")) {
        return "promesse_partie";
      }
      for (const e of gardes.filter((x) => x.statut === "a_valider")) {
        const refus = await tx.emailOutbox.updateMany({
          where: { id: e.id, statut: "a_valider" },
          data: {
            statut: "refuse",
            refuseAt: new Date(),
            refuseMotif: `Aucune indemnité due : ${d.motif}`.slice(0, 1000),
          },
        });
        // Approuvé entre-temps : tout est annulé avec la transaction.
        if (refus.count !== 1) throw new PromessePartie();
      }
      await tx.missionFormateur.updateMany({
        where: { id: d.missionId },
        data: { lettreBlocageMotif: MOTIF_AUCUNE_INDEMNITE },
      });
      await journaliser(
        tx,
        {
          action: "qualiopi.mission.aucune_indemnite",
          targetType: "MissionFormateur",
          targetId: d.missionId,
          changes: { motif: d.motif },
          session: { userId: d.auteurId },
        },
        { exiger: true },
      );
      return "faite";
    }, DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION);
  } catch (err) {
    if (!(err instanceof PromessePartie)) throw err;
    decision = "promesse_partie";
  }
  if (decision !== "faite") return { issue: decision };
  const { envoi } = await remettreEmailIndemnite(d.missionId);
  return { issue: "faite", envoi: envoi === "rien" ? "aucun" : envoi };
}
