/**
 * États et clés partagés des réponses écrites à la main (`submission-reply`,
 * `candidature-reponse`). Module PUR : aucun import, pour qu'une action serveur ou le worker
 * puissent le lire sans tirer l'autre dans leur graphe.
 */

export type GabaritReponse = "submission-reply" | "candidature-reponse";

/**
 * Gabarits qui passent par le circuit « un seul envoi » : type des seules clés Redis.
 * `GabaritReponse` reste inchangé (le marquage manuel et la veille s'en servent).
 */
export type GabaritEnvoiUnique = GabaritReponse | "email-manuel";

/** `tache` : e-mail à gabarit, suivi par tâche de la file (`server/email/trace-envoi.ts`). */
type PorteeCle = GabaritEnvoiUnique | "tache";

export const TTL_MARQUEUR_ENVOYE_SEC = 2_592_000;

export const PREFIXE_ISSUE_INCONNUE = "[issue-inconnue] ";
export const CONSIGNE_VERIFIER_ZEPTOMAIL =
  "Avant de réessayer, cherchez le destinataire dans ZeptoMail (page E-mails envoyés, bouton ZeptoMail, onglet Processed emails), pas dans la boîte Zoho. S'il y figure, ne réessayez pas.";
export const MOTIF_ISSUE_INCONNUE =
  PREFIXE_ISSUE_INCONNUE +
  "Envoi interrompu, on ne sait pas si l'e-mail est parti. " +
  CONSIGNE_VERIFIER_ZEPTOMAIL;
export const MOTIF_REDIS_INDISPONIBLE =
  PREFIXE_ISSUE_INCONNUE +
  "Envoi non tenté : Redis indisponible, et un essai précédent a pu partir. " +
  CONSIGNE_VERIFIER_ZEPTOMAIL;
export const MOTIF_ECHEC_SANS_ENVOI =
  "Envoi non abouti après plusieurs essais, rien n'est parti (erreur technique avant l'envoi). Vous pouvez réessayer.";

/**
 * Le verrou d'envoi (24 h) est toujours posé APRÈS la mise en file : sous 23 h (une heure de
 * marge), son absence prouve que rien n'est parti. Au-delà, elle ne prouve plus rien.
 */
export const PREUVE_ABSENCE_VERROU_MS = 23 * 3600_000;

/** E-mail écrit à la main clos par la veille sans qu'aucun envoi ait pu commencer. */
export const MOTIF_MANUEL_JAMAIS_PARTI =
  "Envoi non abouti : plus aucune tâche ne s'en occupe et rien n'est parti. Vous pouvez réessayer.";

/** E-mail écrit à la main jamais commencé, resté en file au-delà de ce délai (worker). */
export const MOTIF_MANUEL_TROP_ANCIEN =
  PREFIXE_ISSUE_INCONNUE +
  "Resté trop longtemps en attente : vérifiez dans ZeptoMail, puis réécrivez l'e-mail s'il n'y figure pas.";

/** Fin de la mention datée posée sur une alerte refermée parce que sa ligne avait changé. */
export const MENTION_ALERTE_ECARTEE = " : la ligne avait changé.";

/** Clé du verrou d'envoi d'une réponse. */
export const cleVerrouEnvoiReponse = (g: PorteeCle, id: string): string =>
  `verrou:envoi-reponse:${g}:${id}`;

/** Clé du marqueur « le relais a accepté » d'une réponse. */
export const cleMarqueurEnvoiReponse = (g: PorteeCle, id: string): string =>
  `envoye:envoi-reponse:${g}:${id}`;

/** Vrai si le message d'erreur de la ligne est une « issue inconnue ». */
export function estIssueInconnue(errorMsg: string | null | undefined): boolean {
  return (errorMsg ?? "").startsWith(PREFIXE_ISSUE_INCONNUE);
}

/** `cibleType` de l'alerte récapitulative des réponses interrompues (liste dans ses métadonnées). */
export const CIBLE_LOT_REPONSES = "ReponsesEcritesLot";

/**
 * Réponses signalées au plus par liste et par passage de la veille ; la suite attend le passage
 * suivant. Une liste qui atteint ce nombre est peut-être incomplète.
 */
export const LOT_PAR_PASSAGE = 50;
