/**
 * Qualiopi — Server Actions inter-entreprises (R-INTER, 3/3).
 *
 * setSessionInterEntreprisesAction : bascule une session en inter-entreprises.
 * setEnrollmentFinancementAction   : définit le financement PAR participant
 *   (override : financeur, payeur, n° dossier, EDOF, dispositif FT, prix de siège).
 *
 * Contrôle, écriture et trace partent dans UNE transaction : une pièce émise ne change pas
 * d'entreprise (`sessions/reaffectation.ts`), et rien ne change sans trace.
 */

"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminWrite, donneesJournalQualiopi } from "@/server/actions/qualiopi/_guards";
import type { FinancementType, FranceTravailDispositif } from "../../../../prisma/generated/client";
import { assertDossierOuvert } from "@/server/qualiopi/sessions/verrou-dossier-garde";
import { retenirFacturationSession } from "@/server/qualiopi/financements/verrou-facture-session";
import {
  REFUS_EMISSION_EN_COURS,
  REFUS_SESSION_CHANGEE,
  refusChangementEmployeur,
  refusPassageInter,
  refusRetourIntra,
  retenirSessionDeLaPlace,
  verrouillerInscription,
  verrouillerSession,
} from "@/server/qualiopi/sessions/reaffectation";

type ActionResult<T> = { data: T } | { error: string };

const FINANCEMENT_TYPES = ["direct", "opco", "cpf", "france_travail", "mixte"] as const;
const FT_DISPOSITIFS = ["aif", "poei", "csp"] as const;

const setInterSchema = z.object({
  sessionId: z.string().uuid(),
  interEntreprises: z.boolean(),
});

export async function setSessionInterEntreprisesAction(
  input: z.infer<typeof setInterSchema>,
): Promise<ActionResult<{ sessionId: string }>> {
  const session = await requireAdminWrite();
  const parsed = setInterSchema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  const { sessionId, interEntreprises } = parsed.data;
  // ADR 0060 — écriture VERROU : refusée sur un dossier clos.
  const verrou = await assertDossierOuvert(sessionId);
  if (!verrou.ok) return verrou;

  try {
    const refus = await prisma.$transaction(async (tx) => {
      const actuelle = await verrouillerSession(tx, sessionId);
      if (actuelle === null) return "Session introuvable";
      if (actuelle.interEntreprises === interEntreprises) return null;
      if (!interEntreprises) {
        const motif = await refusRetourIntra(tx, sessionId, actuelle.clientId);
        if (motif !== null) return motif;
      } else {
        // Une facture globale en cours d'émission n'est pas encore lisible : on ne passe pas devant.
        if (!(await retenirFacturationSession(tx, sessionId))) return REFUS_EMISSION_EN_COURS;
        const motif = await refusPassageInter(tx, sessionId);
        if (motif !== null) return motif;
      }
      await tx.trainingSession.update({ where: { id: sessionId }, data: { interEntreprises } });
      await tx.activityLog.create({
        data: await donneesJournalQualiopi({
          action: "qualiopi.session.inter_entreprises",
          targetType: "TrainingSession",
          targetId: sessionId,
          changes: { interEntreprises, avant: actuelle.interEntreprises, apres: interEntreprises },
          session,
        }),
      });
      return null;
    });
    if (refus !== null) return { error: refus };
  } catch {
    return { error: "Erreur lors de la mise à jour de la session" };
  }

  return { data: { sessionId } };
}

const setEnrollmentFinancementSchema = z.object({
  enrollmentId: z.string().uuid(),
  financementType: z.enum(FINANCEMENT_TYPES).nullable().optional(),
  clientId: z.string().uuid().nullable().optional(),
  numeroDossierOpco: z.string().max(60).nullable().optional(),
  /** true → pose edofVerifieAt = now ; false → efface. */
  edofVerifie: z.boolean().optional(),
  ftDispositif: z.enum(FT_DISPOSITIFS).nullable().optional(),
  /** Prix HT du siège pour ce participant, en euros (converti en centimes). */
  montantHtEuros: z.number().min(0).nullable().optional(),
});

export async function setEnrollmentFinancementAction(
  input: z.infer<typeof setEnrollmentFinancementSchema>,
): Promise<ActionResult<{ enrollmentId: string }>> {
  const session = await requireAdminWrite();
  const parsed = setEnrollmentFinancementSchema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  const v = parsed.data;
  // ADR 0060 — écriture VERROU : refusée sur un dossier clos.
  const verrou = await assertDossierOuvert({ enrollmentId: v.enrollmentId });
  if (!verrou.ok) return verrou;

  const data: {
    financementType?: FinancementType | null;
    clientId?: string | null;
    numeroDossierOpco?: string | null;
    edofVerifieAt?: Date | null;
    ftDispositif?: FranceTravailDispositif | null;
    montantHtCents?: number | null;
  } = {};
  if (v.financementType !== undefined) data.financementType = v.financementType;
  if (v.clientId !== undefined) data.clientId = v.clientId;
  if (v.numeroDossierOpco !== undefined) data.numeroDossierOpco = v.numeroDossierOpco;
  if (v.edofVerifie !== undefined) data.edofVerifieAt = v.edofVerifie ? new Date() : null;
  if (v.ftDispositif !== undefined) data.ftDispositif = v.ftDispositif;
  if (v.montantHtEuros !== undefined)
    data.montantHtCents = v.montantHtEuros === null ? null : Math.round(v.montantHtEuros * 100);

  if (Object.keys(data).length === 0) return { error: "Aucun champ à mettre à jour" };

  try {
    const refus = await prisma.$transaction(async (tx) => {
      // La session AVANT la place, comme le retour en intra : sinon les deux s'interbloquent.
      const retenue = await retenirSessionDeLaPlace(tx, v.enrollmentId);
      const actuelle = await verrouillerInscription(tx, v.enrollmentId);
      if (retenue === null || actuelle === null) return "Inscription introuvable";
      if (actuelle.sessionId !== retenue.sessionId) return REFUS_SESSION_CHANGEE;
      const change = data.clientId !== undefined && data.clientId !== actuelle.clientId;
      if (data.clientId !== undefined) {
        const motif = await refusChangementEmployeur(tx, v.enrollmentId, actuelle, data.clientId);
        if (motif !== null) return motif;
      }
      await tx.enrollment.update({ where: { id: v.enrollmentId }, data });
      await tx.activityLog.create({
        data: await donneesJournalQualiopi({
          action: "qualiopi.enrollment.financement",
          targetType: "Enrollment",
          targetId: v.enrollmentId,
          changes: {
            ...data,
            edofVerifieAt: data.edofVerifieAt ? "set" : data.edofVerifieAt,
            ...(change ? { employeur: { avant: actuelle.clientId, apres: data.clientId } } : {}),
          },
          session,
        }),
      });
      return null;
    });
    if (refus !== null) return { error: refus };
  } catch {
    return { error: "Erreur lors de la mise à jour du financement de l'inscription" };
  }

  return { data: { enrollmentId: v.enrollmentId } };
}
