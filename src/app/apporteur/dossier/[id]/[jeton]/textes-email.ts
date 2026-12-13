// Lot 3 du changement d'e-mail : les textes de « Mon adresse e-mail » (espace) et de la page des liens.
// Français simple, peu de mots. Écrire « Axion-IA.com », jamais « Axion-IA » seul.
export const TEXTES_EMAIL = {
  titre: "Mon adresse e-mail",
  actuelle: (masquee: string) => `Nous vous écrivons sur ${masquee}.`,
  champ: "Ma nouvelle adresse e-mail",
  changer: "Changer mon adresse",
  attenteTitre: "Regardez vos e-mails",
  attenteLigne: (masquee: string, heure: string) =>
    `Lien envoyé à ${masquee}. Valable jusqu'à ${heure}.`,
  annuler: "Annuler",
  consoleEtat: "Changement d'adresse : réservé à l'apporteur.",
  /** Le message de l'adresse `?email=<code>` : codes fermés, jamais l'adresse. */
  codes: {
    envoye: "C'est envoyé. Ouvrez le message reçu sur la nouvelle adresse (valable 24 h).",
    deja: "C'est déjà votre adresse.",
    invalide: "Cette adresse e-mail n'est pas valide.",
    trop: "Trop de demandes. Réessayez plus tard.",
    "iban-en-cours":
      "Une demande de changement de compte bancaire est en cours. Réessayez après sa décision.",
    ferme: "Ce service est fermé pour le moment.",
    impossible: "Cette demande n'est pas possible pour ce dossier.",
    emprunt: "Cette action doit être faite par l'apporteur lui-même.",
    annule: "C'est annulé. Votre adresse ne change pas.",
    recent: "Votre adresse vient de changer. Un nouveau changement sera possible 7 jours après.",
    plafond: "Vous avez déjà fait trois demandes ce mois-ci. Écrivez-nous.",
    technique: "Un souci technique. Réessayez dans un instant.",
    confirmee: "Trop tard : la nouvelle adresse est déjà confirmée.",
  },
  // Page des liens de l'e-mail.
  lienMort: "Ce lien n'est plus valable.",
  confirmerTitre: "Confirmer cette adresse",
  confirmerLigne: (masquee: string) => `Les messages d'Axion-IA.com iront sur ${masquee}.`,
  confirmerBouton: "Confirmer cette adresse",
  confirmeLigne: "C'est fait. Votre lien d'accès ne change pas.",
  opposerTitre: "Ce n'est pas moi",
  opposerLigne:
    "Nous coupons la demande et votre ancien lien d'accès. Un nouveau lien vous arrive dans un message séparé.",
  opposerBouton: "Ce n'est pas moi",
  opposeLigne: "C'est noté. Nous vous écrivons dans un message séparé.",
} as const;

export type CodeEmail = keyof typeof TEXTES_EMAIL.codes;

/** Le texte d'un code d'adresse ; tout code inconnu n'affiche rien. */
export function texteDuCode(code: string | undefined): string | null {
  if (!code) return null;
  return Object.prototype.hasOwnProperty.call(TEXTES_EMAIL.codes, code)
    ? TEXTES_EMAIL.codes[code as CodeEmail]
    : null;
}
