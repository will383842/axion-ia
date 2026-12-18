/**
 * Mise en file d'un e-mail écrit à la main (parcours E1).
 *
 * Le clic « Envoyer » vaut validation (décision de Will) : l'aperçu a été relu, l'e-mail part tout
 * de suite. Ce module ne fait donc que VÉRIFIER puis poser la ligne « en_file » et le job :
 *
 *   · acte + interrupteur ; ligne de CET auteur, encore brouillon ;
 *   · l'empreinte de l'aperçu renvoyée par l'écran doit être celle du rendu figé ET des pièces
 *     actuelles : ce qui part est ce qui a été vu ;
 *   · opposition relue ICI (premier contact opposé : refus) et mise à l'écart / rebond dur ;
 *   · une ligne déjà en file ou partie rend « déjà envoyé » sans rien refaire : un double clic
 *     ne produit qu'un job (identifiant de job tiré de la ligne).
 * Le worker relit tout AU DÉPART : ceci ne dispense de rien.
 */

import { MESSAGE_PREMIER_CONTACT_OPPOSE } from "@/lib/email-manuel/composeur";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { estOpposee } from "@/server/email/opposition";
import { verdictAvantEnvoi } from "@/server/email/verdict-envoi";
import { enqueueEmail } from "@/server/queue/queues";

import {
  echecBrouillon,
  estUuid,
  garde,
  type ActeurBrouillon,
  type EchecBrouillon,
} from "./brouillon";
import { piecesJoignables } from "./geler";
import { empreinteApercu } from "./rendu";

export type RefusEnvoi = "apercu_perime" | "oppose" | "retenu" | "file";

export type ResultatEnvoi =
  | { readonly ok: true; readonly dejaParti: boolean }
  | { readonly ok: false; readonly refus: RefusEnvoi; readonly message: string }
  | EchecBrouillon;

const MESSAGES_ENVOI: Readonly<Record<RefusEnvoi, string>> = {
  apercu_perime:
    "Le message a changé depuis l'aperçu. Regardez l'aperçu à nouveau avant d'envoyer.",
  oppose: MESSAGE_PREMIER_CONTACT_OPPOSE,
  retenu:
    "Cette adresse ne peut pas recevoir de message (effacement demandé ou adresse en rebond).",
  file: "L'envoi n'a pas pu être lancé. Rien n'est parti : réessayez dans un instant.",
};

function refuser(refus: RefusEnvoi): ResultatEnvoi {
  return { ok: false, refus, message: MESSAGES_ENVOI[refus] };
}

/** Identifiant du job : tiré de la ligne, donc unique par e-mail (BullMQ refuse « : »). */
export const idJobEmailManuel = (emailManuelId: string): string => `email-manuel-${emailManuelId}`;

export async function envoyerEmailManuel(entree: {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
  readonly empreinte: string;
}): Promise<ResultatEnvoi> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  if (!estUuid(entree.emailManuelId) || typeof entree.empreinte !== "string") {
    return echecBrouillon("inconnu");
  }

  const ligne = await prisma.emailManuel.findFirst({
    where: { id: entree.emailManuelId, ecritParId: entree.acteur.id },
  });
  if (!ligne || ligne.clientId === null) return echecBrouillon("inconnu");
  // Double clic, ou réponse perdue : déjà en route ou partie, rien à refaire.
  if (ligne.statut !== "brouillon") {
    return ligne.statut === "en_file" || ligne.statut === "envoye"
      ? { ok: true, dejaParti: true }
      : echecBrouillon("inconnu");
  }
  if (ligne.corpsHtml === null || ligne.corpsTexte === null || ligne.messageId === null) {
    return refuser("apercu_perime");
  }
  const pieces = await piecesJoignables(ligne.id);
  const attendue = empreinteApercu(
    ligne.objet,
    ligne.corpsHtml,
    pieces.map((p) => p.id),
  );
  if (attendue !== entree.empreinte) return refuser("apercu_perime");

  const adresse = decryptPii(ligne.destinataireChiffre);
  if (!isDecryptedEmailUsable(adresse)) return echecBrouillon("inconnu");

  // Opposition : un PREMIER contact opposé est bloqué. Lecture qui LÈVE si la base ne répond pas :
  // dans le doute, rien ne part. (Échange en cours : pas de blocage, le bandeau de l'aperçu informe.)
  if (ligne.premierContact && (await estOpposee(adresse))) return refuser("oppose");
  const verdict = await verdictAvantEnvoi(adresse, {
    template: "email-manuel",
    marketing: false,
    sollicitation: false,
  });
  if (verdict.retenu) return refuser("retenu");

  // Le premier à passer en « en_file » gagne : la condition du statut rend le double clic inoffensif.
  const pris = await prisma.emailManuel.updateMany({
    where: { id: ligne.id, ecritParId: entree.acteur.id, statut: "brouillon" },
    data: { statut: "en_file", misEnFileLe: new Date(), modifieLe: new Date() },
  });
  if (pris.count !== 1) return { ok: true, dejaParti: true };

  let enfile = false;
  try {
    const r = await enqueueEmail(
      "email-manuel",
      // Aucune adresse dans Redis : le worker la relit et la déchiffre au départ.
      "",
      "fr",
      { emailManuelId: ligne.id, piecesIds: pieces.map((p) => p.id) },
      {
        jobId: idJobEmailManuel(ligne.id),
        // La validation EST l'aperçu : pas de corbeille, pas de double garage.
        bypassValidation: true,
        clientId: ligne.clientId,
        entityType: "EmailManuel",
        entityId: ligne.id,
      },
    );
    enfile = r.enqueued;
  } catch {
    enfile = false;
  }
  if (!enfile) {
    // Rien n'est parti : on rend la main (brouillon), sans effacer quoi que ce soit.
    await prisma.emailManuel.updateMany({
      where: { id: ligne.id, statut: "en_file" },
      data: { statut: "brouillon", misEnFileLe: null, modifieLe: new Date() },
    });
    return refuser("file");
  }
  return { ok: true, dejaParti: false };
}
