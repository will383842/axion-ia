/**
 * Réseau d'apporteurs — l'ANNONCE d'une proposition de rendez-vous écartée (lot L4a).
 *
 * Quand le dirigeant écarte une proposition (« Ce n'est pas lui »), le motif qu'il a saisi est
 * transmis à l'apporteur par écrit (obligation d'information motivée). Une fois par écartement :
 * le geste `ecarterProposition` ne réussit qu'une fois, donc cet émetteur n'est appelé qu'une
 * fois par proposition.
 *
 * Aucune de ces fonctions ne LÈVE vers son appelant : un écartement acté ne se défait pas parce
 * qu'un e-mail n'a pas pu partir (l'échec est signalé).
 *
 * ⚠️ Tourne aussi dans le WORKER : aucun `server-only`.
 */

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { envoyer } from "./envois";
import { signalerErreurReseau } from "./signaler";

/**
 * Clé d'idempotence : une par proposition écartée. Une présentation peut voir plusieurs propositions
 * écartées ; une clé par présentation faisait ignorer la seconde annonce pendant 7 jours.
 */
export function jobIdPropositionEcarte(presentationId: string, propositionId?: string): string {
  return propositionId
    ? `apporteur-proposition-ecartee-${presentationId}-${propositionId}`
    : `apporteur-proposition-ecartee-${presentationId}`;
}

/** Rend vrai si l'e-mail part (ou attend validation) ; faux sinon (échec, apporteur retiré…). */
export async function annoncerPropositionEcarte(
  presentationId: string,
  motif: string,
  propositionId?: string,
): Promise<boolean> {
  try {
    const p = await prisma.presentationEntreprise.findUnique({
      where: { id: presentationId },
      select: {
        id: true,
        denomination: true,
        apporteur: { select: { prenom: true, email: true } },
      },
    });
    if (!p) return false;
    const email = decryptPii(p.apporteur.email) ?? "";
    if (!email) return false;
    const r = await envoyer({
      gabarit: "apporteur-proposition-ecartee",
      destinataire: email,
      payload: {
        contactName: decryptPii(p.apporteur.prenom) ?? "",
        entreprise: p.denomination,
        motif,
      },
      entityType: "PresentationEntreprise",
      entityId: p.id,
      jobId: jobIdPropositionEcarte(p.id, propositionId),
    });
    return r === "envoye" || r === "en-validation";
  } catch (err) {
    signalerErreurReseau("annonce proposition écartée", err);
    return false;
  }
}
