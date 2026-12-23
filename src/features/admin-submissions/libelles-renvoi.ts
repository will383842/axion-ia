/**
 * Mots de la console pour le pré-vol, le renvoi et l'appel (lot L4c).
 *
 * Module PUR (aucun import) : le composeur, l'historique et les boutons le lisent sans tirer
 * la base. Une phrase simple par code ; jamais d'adresse ni de nom de personne dedans.
 */

/** Une réponse « retardée » (boîte pleine) ne se renvoie qu'après ce délai (24 h). */
export const DELAI_RENVOI_RETARDEE_MS = 24 * 3600_000;

/** Le délai de 24 h est-il passé depuis `depuis` (le premier envoi) ? Sans date connue : non (on ne devine pas). */
export function delaiRenvoiAtteint(depuis: Date | null | undefined, maintenant: Date): boolean {
  if (!depuis) return false;
  return maintenant.getTime() - depuis.getTime() >= DELAI_RENVOI_RETARDEE_MS;
}

export const LIBELLES_REFUS_ENVOI: Readonly<Record<string, string>> = {
  adresse_en_rebond_dur:
    "Cette adresse a déjà refusé un message (elle n'existe pas) : rien n'est envoyé. Écrivez à une autre adresse ou appelez la personne.",
  personne_ecartee:
    "Cette personne a demandé l'effacement de ses données : aucun message ne peut lui être envoyé.",
  verification_requise:
    "Vérifiez d'abord dans ZeptoMail que le message n'est pas parti, puis cochez la case de confirmation.",
  plainte_indesirable:
    "La personne a classé votre message en indésirable : ne lui écrivez plus sans son accord.",
  not_resendable: "Cette réponse ne peut pas être renvoyée dans son état actuel.",
  adresse_invalide: "Cette adresse n'est pas valable.",
  invalid_input: "Les informations saisies ne sont pas valables.",
  invalid_recipient: "Adresse du destinataire illisible (à vérifier avec l'admin).",
  not_found: "Réponse introuvable.",
  not_retryable: "Cette réponse n'est pas rejouable.",
  enqueue_failed: "File d'envoi indisponible : réessayez dans un instant.",
  db_failed: "Échec d'enregistrement en base.",
  unauthorized: "Session expirée : reconnectez-vous.",
  forbidden: "Droits insuffisants.",
};

export function libelleRefusEnvoi(code: string): string {
  return LIBELLES_REFUS_ENVOI[code] ?? `Échec de l'envoi (${code}).`;
}

/**
 * Le lien « Appeler » d'un numéro : `tel:` + chiffres (et un « + » de tête). Rend `null` si le
 * numéro n'a pas au moins 6 chiffres : jamais un lien cassé.
 */
export function lienAppel(telephone: string | null | undefined): string | null {
  const brut = (telephone ?? "").trim();
  const chiffres = brut.replace(/\D/g, "");
  if (chiffres.length < 6) return null;
  return `tel:${brut.startsWith("+") ? "+" : ""}${chiffres}`;
}
