/**
 * Ce que le relais d'envoi nous apprend d'une RÉPONSE écrite à la main depuis la console
 * (`SubmissionReply`) : rebond dur, rebond mou, plainte. Lot L4b.
 *
 * ## Les règles, et pourquoi
 *
 *  · Rebond MOU (boîte pleine, serveur indisponible) : l'état reste `sent`, seul
 *    `livraison_evenement = 'rebond-mou'` est noté. Le relais réessaie seul ; afficher « Rejeté »
 *    condamnerait une adresse correcte.
 *  · Rebond DUR : `bounced` sur la DERNIÈRE réponse partie dans la fenêtre seulement (même règle
 *    que `rebondirReponseCandidature`). Un rebond arrive avec une adresse et une heure, pas avec
 *    une référence : marquer toutes les réponses de la fenêtre en accuserait des innocentes.
 *  · Idempotent : si cette dernière réponse est DÉJÀ `bounced`, on ne descend pas à la précédente
 *    et on n'alerte pas une seconde fois (le relais rejoue ses webhooks).
 *  · Plainte : `complained` sur la dernière réponse partie dans les 30 jours.
 *  · Alerte Telegram `REPONSE_NON_REMISE` : sans AUCUNE donnée personnelle (ni adresse, ni nom, ni
 *    objet, ni extrait). Dédoublonnée par la TRANSITION d'état (une seule fois par réponse et par
 *    nature) et tracée par `alerte_livraison_le`.
 *  · Colonnes L4a absentes (P2022, fenêtre entre la mise en ligne du code et celle de la
 *    migration, voir « DEUX conteneurs » d'AGENTS.md) : on retombe sur l'écriture de
 *    `deliveryStatus` seule. Le rebond mou, qui n'écrit QUE les colonnes de livraison, ne fait
 *    alors rien.
 *
 * Aucune fonction ici ne doit faire échouer le webhook : l'appelant entoure chaque appel d'un
 * `try/catch` (un 500 répété ferait désabonner le relais).
 */

import { resolveSubmissionLabel } from "@/features/admin-submissions/type-labels";
import { masquerMotifLivraison } from "@/lib/email/etat-livraison";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { notify } from "@/server/notifications";
import type { NatureReponseNonRemise } from "@/server/notifications/types";
import { motifDitAdresseInexistante } from "./domaine-d-envoi";

/** Fenêtre d'une plainte : la dernière réponse partie dans les 30 jours. */
export const FENETRE_PLAINTE_JOURS = 30;

/** Un second rebond mou plus de 24 h après le premier devient une alerte. */
export const DELAI_REBOND_MOU_DURABLE_MS = 24 * 3600_000;

/** Colonne absente (P2022) : la migration L4a n'est pas encore passée sur cette base. */
export function colonneAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2022";
}

type StatutLu = "sent" | "bounced" | "delivered" | "complained";

/** La dernière réponse partie dans la fenêtre. Ne lit AUCUNE colonne L4a (jamais de P2022 ici). */
async function derniereReponse(
  demandeIds: string[],
  depuis: Date,
  fin: Date,
  statuts: StatutLu[],
): Promise<{
  id: string;
  submissionId: string;
  sentAt: Date | null;
  deliveryStatus: string;
} | null> {
  return prisma.submissionReply.findFirst({
    where: {
      submissionId: { in: demandeIds },
      sentAt: { gte: depuis, lte: fin },
      deliveryStatus: { in: statuts },
    },
    orderBy: { sentAt: "desc" },
    select: { id: true, submissionId: true, sentAt: true, deliveryStatus: true },
  });
}

/** Les demandes d'une adresse, par empreinte de recherche (`toEmail` est chiffré, non comparable). */
export async function demandesDeLAdresse(adresse: string): Promise<string[]> {
  const empreinte = hashEmailForLookup(adresse);
  if (empreinte === null) return [];
  const demandes = await prisma.submission.findMany({
    where: { contactEmailHash: empreinte },
    select: { id: true },
  });
  return demandes.map((d) => d.id);
}

/**
 * Alerte « réponse non arrivée ». Le payload ne porte que des libellés de catalogue, des dates et
 * l'identifiant de la demande. Meilleur effort : ne lève jamais.
 */
async function alerter(
  reponse: { id: string; submissionId: string; sentAt: Date | null },
  nature: NatureReponseNonRemise,
): Promise<void> {
  let typeDemande: string | undefined;
  let recueLe: string | undefined;
  try {
    const demande = await prisma.submission.findUnique({
      where: { id: reponse.submissionId },
      select: { type: true, details: true, submittedAt: true },
    });
    if (demande) {
      const details = demande.details;
      const unifie =
        typeof details === "object" && details !== null && !Array.isArray(details)
          ? (details as Record<string, unknown>)["unifiedType"]
          : undefined;
      typeDemande = resolveSubmissionLabel(
        demande.type,
        typeof unifie === "string" ? unifie : null,
      );
      recueLe = demande.submittedAt.toISOString();
    }
  } catch {
    // Le libellé du type manque : l'alerte part quand même, sans lui.
  }
  try {
    await notify({
      category: "REPONSE_NON_REMISE",
      payload: {
        submissionId: reponse.submissionId,
        ...(typeDemande !== undefined ? { typeDemande } : {}),
        nature,
        ...(reponse.sentAt ? { envoyeeLe: reponse.sentAt.toISOString() } : {}),
        ...(recueLe !== undefined ? { recueLe } : {}),
      },
      dedupKey: `reponse-non-remise:${reponse.id}:${nature}`,
    });
  } catch {
    // Le hub ne lève pas ; ceinture.
  }
}

/**
 * Un rebond lu sur l'adresse d'une personne qui a une ou plusieurs demandes.
 *
 * `depuis` : début de la fenêtre de rattachement (72 h avant le rebond).
 */
export async function noterRebondSurReponses(input: {
  demandeIds: string[];
  type: "hard" | "soft";
  survenuLe: Date;
  depuis: Date;
  motif: string | null;
  maintenant?: Date;
}): Promise<void> {
  if (input.demandeIds.length === 0) return;
  const maintenant = input.maintenant ?? new Date();
  const derniere = await derniereReponse(input.demandeIds, input.depuis, input.survenuLe, [
    "sent",
    "bounced",
  ]);
  // Rien de parti dans la fenêtre, ou DÉJÀ rejetée (rejeu du webhook) : on ne descend pas.
  if (derniere === null || derniere.deliveryStatus !== "sent") return;

  const motif = masquerMotifLivraison(input.motif);

  if (input.type === "soft") {
    await noterRebondMou(derniere, input.survenuLe, motif, maintenant);
    return;
  }

  let count: number;
  try {
    ({ count } = await prisma.submissionReply.updateMany({
      where: { id: derniere.id, deliveryStatus: "sent" },
      data: {
        deliveryStatus: "bounced",
        livraisonEvenement: "rebond-dur",
        livraisonLe: input.survenuLe,
        livraisonMotif: motif,
        alerteLivraisonLe: maintenant,
      },
    }));
  } catch (e) {
    if (!colonneAbsente(e)) throw e;
    ({ count } = await prisma.submissionReply.updateMany({
      where: { id: derniere.id, deliveryStatus: "sent" },
      data: { deliveryStatus: "bounced" },
    }));
  }
  if (count === 0) return;
  await alerter(derniere, motifDitAdresseInexistante(motif) ? "adresse-inexistante" : "refusee");
}

/**
 * Rebond MOU : l'état reste `sent`. Le premier est noté ; un second, plus de 24 h après, alerte une
 * fois (boîte pleine qui dure). Le relais réessaie seul entre-temps.
 */
async function noterRebondMou(
  derniere: { id: string; submissionId: string; sentAt: Date | null },
  survenuLe: Date,
  motif: string | null,
  maintenant: Date,
): Promise<void> {
  try {
    const etat = await prisma.submissionReply.findUnique({
      where: { id: derniere.id },
      select: { livraisonEvenement: true, livraisonLe: true, alerteLivraisonLe: true },
    });
    if (etat === null) return;

    if (etat.livraisonEvenement !== "rebond-mou") {
      await prisma.submissionReply.updateMany({
        where: { id: derniere.id, deliveryStatus: "sent" },
        data: { livraisonEvenement: "rebond-mou", livraisonLe: survenuLe, livraisonMotif: motif },
      });
      return;
    }

    // Déjà un rebond mou : on garde la date du PREMIER, et on alerte une fois s'il dure.
    const premier = etat.livraisonLe;
    if (
      premier !== null &&
      etat.alerteLivraisonLe === null &&
      survenuLe.getTime() - premier.getTime() > DELAI_REBOND_MOU_DURABLE_MS
    ) {
      const { count } = await prisma.submissionReply.updateMany({
        where: { id: derniere.id, alerteLivraisonLe: null },
        data: { alerteLivraisonLe: maintenant },
      });
      if (count > 0) await alerter(derniere, "retardee");
    }
  } catch (e) {
    // Colonnes de livraison absentes : rien à noter, l'état `sent` reste exact.
    if (!colonneAbsente(e)) throw e;
  }
}

/**
 * Une plainte pour spam : la DERNIÈRE réponse partie dans les 30 jours passe `complained`.
 * Rejeu : si elle l'est déjà, rien. Ne lève jamais vers le webhook (l'appelant entoure d'un try).
 */
export async function noterPlainteSurReponses(input: {
  demandeIds: string[];
  maintenant?: Date;
}): Promise<void> {
  if (input.demandeIds.length === 0) return;
  const maintenant = input.maintenant ?? new Date();
  const depuis = new Date(maintenant.getTime() - FENETRE_PLAINTE_JOURS * 24 * 3600_000);
  const derniere = await derniereReponse(input.demandeIds, depuis, maintenant, [
    "sent",
    "delivered",
    "complained",
  ]);
  if (derniere === null || derniere.deliveryStatus === "complained") return;

  let count: number;
  try {
    ({ count } = await prisma.submissionReply.updateMany({
      where: { id: derniere.id, deliveryStatus: { in: ["sent", "delivered"] } },
      data: {
        deliveryStatus: "complained",
        livraisonEvenement: "plainte",
        livraisonLe: maintenant,
        alerteLivraisonLe: maintenant,
      },
    }));
  } catch (e) {
    if (!colonneAbsente(e)) throw e;
    ({ count } = await prisma.submissionReply.updateMany({
      where: { id: derniere.id, deliveryStatus: { in: ["sent", "delivered"] } },
      data: { deliveryStatus: "complained" },
    }));
  }
  if (count === 0) return;
  await alerter(derniere, "indesirable");
}
