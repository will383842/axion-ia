/**
 * La mention et le statut d'un collaborateur, dits partout avec les MÊMES mots (PUR : aussi lu côté client).
 * Décision de Will (09/12 et 11/12/2026) : « Collaborateur / Collaboratrice Axion-IA.com », jamais un autre
 * intitulé sur un support remis à un client. Une copie écrite ailleurs fait échouer `textes-uniques.spec.ts`.
 */
export const MENTION_COLLABORATEUR = "Collaborateur Axion-IA.com";
export const MENTION_COLLABORATRICE = "Collaboratrice Axion-IA.com";

export function mentionApporteur(accord: "f" | "m"): string {
  return accord === "f" ? MENTION_COLLABORATRICE : MENTION_COLLABORATEUR;
}

/** La même mention de statut, à la personne qui la dit. */
export const SOUS_MON_STATUT = "sous mon propre statut professionnel";
export const SOUS_VOTRE_STATUT = "sous votre propre statut professionnel";
export const SOUS_SON_STATUT = "sous son propre statut professionnel";

/** En pied de fiche client (charte B20), avec l'apostrophe typographique. */
export const PHRASE_STATUT =
  "Les collaborateurs d’Axion-IA.com exercent sous leur propre statut professionnel.";
