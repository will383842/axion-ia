/**
 * Pré-vol d'une réponse écrite à la main (lot L4c).
 *
 * Avant d'enregistrer une réponse, on relit le verdict d'envoi (`verdictAvantEnvoi`) : l'adresse a-t-elle
 * déjà donné un rebond DUR (adresse inexistante) ? la personne est-elle mise à l'écart après une
 * demande d'effacement ? Le worker relit la mise à l'écart au départ, mais PAS le rebond dur d'une
 * réponse : sur ce point, ce pré-vol est le seul garde. Une panne de lecture n'interdit rien (repli
 * ouvert, comme pour les autres envois).
 *
 * L'OPPOSITION ne retient pas une réponse (elle ne retient que les sollicitations) : elle ne donne
 * qu'un avertissement affiché, jamais un refus.
 *
 * Ce module n'est PAS une action serveur : il peut exporter des types et des fonctions pures.
 */
import { prisma } from "@/lib/prisma";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { verdictAvantEnvoi } from "@/server/email/verdict-envoi";

export type CodeRefusPreVol = "adresse_en_rebond_dur" | "personne_ecartee";

/** Le gabarit des réponses de la console : ni marketing, ni sollicitation. */
const GABARIT_REPONSE = "submission-reply";

/** Code d'erreur seul : une erreur de base peut citer l'adresse. */
function codeDErreur(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code === "string") return code;
  return e instanceof Error ? e.name : "erreur";
}

/** Cette adresse peut-elle recevoir une réponse ? Rend le motif de refus, ou `null`. */
export async function refusPreVol(adresse: string): Promise<CodeRefusPreVol | null> {
  try {
    const verdict = await verdictAvantEnvoi(adresse, {
      template: GABARIT_REPONSE,
      marketing: false,
      sollicitation: false,
    });
    if (!verdict.retenu) return null;
    if (verdict.motif === "ecarte_effacement") return "personne_ecartee";
    if (verdict.motif === "rebond_dur") return "adresse_en_rebond_dur";
    return null;
  } catch (e) {
    console.error("[pre-vol-reponse] lecture impossible, le worker relira :", codeDErreur(e));
    return null;
  }
}

/** La personne s'est-elle opposée à être sollicitée ? Avertissement seulement. */
export async function adresseEnOpposition(adresse: string): Promise<boolean> {
  try {
    const empreinte = hashEmailForLookup(adresse);
    if (empreinte === null) return false;
    const ligne = await prisma.emailOpposition.findUnique({
      where: { emailHash: empreinte },
      select: { id: true },
    });
    return ligne !== null;
  } catch (e) {
    console.error("[pre-vol-reponse] opposition illisible :", codeDErreur(e));
    return false;
  }
}

export interface BandeauPreVol {
  readonly refus: CodeRefusPreVol | null;
  readonly opposition: boolean;
}

/**
 * Ce que le bandeau du fil doit dire pour la demande. `null` si rien à dire OU si la lecture
 * échoue : le bandeau est accessoire, l'envoi, lui, refuse de toute façon.
 */
export async function lireBandeauPreVol(submissionId: string): Promise<BandeauPreVol | null> {
  try {
    const demande = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: { contactEmail: true },
    });
    if (!demande) return null;
    const adresse = decryptPii(demande.contactEmail);
    if (!isDecryptedEmailUsable(adresse)) return null;
    const [refus, opposition] = await Promise.all([
      refusPreVol(adresse),
      adresseEnOpposition(adresse),
    ]);
    return refus === null && !opposition ? null : { refus, opposition };
  } catch (e) {
    console.error("[pre-vol-reponse] bandeau illisible :", codeDErreur(e));
    return null;
  }
}
