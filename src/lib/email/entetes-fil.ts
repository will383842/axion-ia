// Lot L4f — en-têtes de fil des réponses écrites à la main (gabarit `submission-reply`).
//
// Interrupteur `REPONSES_ENTETES_FIL`, lu par le WORKER d'e-mails (app Coolify `axion-ia-worker`),
// ÉTEINT par défaut : valeur exactement `true` pour l'allumer. Éteint, l'envoi est strictement
// celui d'avant (aucun en-tête de plus, même nom d'expéditeur).
//
// À vérifier avant d'allumer : le transport est SMTP (nodemailer → ZeptoMail). Le relais peut
// réécrire le `Message-ID` ; une sonde manuelle doit prouver qu'il garde le nôtre (lot L4e).

/** Nom d'expéditeur des réponses écrites à la main, interrupteur allumé. */
export const NOM_EXPEDITEUR_REPONSE = "Williams · Axion-IA.com";

const DOMAINE_MESSAGE_ID = "axion-ia.com";

export function reponsesEntetesFilActives(): boolean {
  return process.env.REPONSES_ENTETES_FIL === "true";
}

/** `Message-ID` calculé (rien à stocker) : `<reponse-<replyId>@axion-ia.com>`. */
export function messageIdReponse(replyId: string): string {
  return `<reponse-${replyId}@${DOMAINE_MESSAGE_ID}>`;
}

/** Entoure de chevrons un identifiant lu en base s'il n'en porte pas ; null si inutilisable. */
export function identifiantEntete(brut: string | null | undefined): string | null {
  const v = (brut ?? "").replace(/[\r\n]/g, "").trim();
  if (!v) return null;
  return v.startsWith("<") && v.endsWith(">") ? v : `<${v.replace(/[<>]/g, "")}>`;
}

export interface EnTetesFil {
  messageId: string;
  inReplyTo?: string;
  references?: string;
  fromName: string;
}

/** Compose les en-têtes ; `dernierRecu` = dernier `internetMessageId` reçu de la personne, s'il existe. */
export function composerEnTetesFil(
  replyId: string,
  dernierRecu: string | null | undefined,
): EnTetesFil {
  const parent = identifiantEntete(dernierRecu);
  const messageId = messageIdReponse(replyId);
  return {
    messageId,
    ...(parent ? { inReplyTo: parent } : {}),
    // Notre identifiant EN TÊTE de `References` : si le relais réécrit le `Message-ID`, le client
    // de la personne le recopie quand même en répondant, et la réponse reste rattachée.
    references: parent ? `${messageId} ${parent}` : messageId,
    fromName: NOM_EXPEDITEUR_REPONSE,
  };
}
