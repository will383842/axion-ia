/**
 * La mention de bas de bloc contact, IDENTIQUE sur toutes les fiches remises aux clients : « Collaborateur
 * Axion-IA.com » / « Collaboratrice Axion-IA.com » (décision de Will, 09/12/2026). JAMAIS « apporteur
 * d'affaires » ni « indépendant » sur une fiche client (charte § 2). L'accord vient de `accordDe` (fiche de
 * la personne) ou du choix de l'onglet, jamais du prénom.
 */
const MARQUE = "Axion-IA.com";

export function mentionApporteur(accord: "f" | "m"): string {
  return `${accord === "f" ? "Collaboratrice" : "Collaborateur"} ${MARQUE}`;
}

/**
 * Le statut, dit une fois par fiche, discrètement en pied (charte B20), puis qui fait quoi. Écrit avec
 * l'apostrophe typographique, comme la charte.
 */
export const PHRASE_STATUT =
  "Les collaborateurs d’Axion-IA.com exercent sous leur propre statut professionnel.";
export const PHRASE_MISSION = "Axion-IA.com établit le devis et réalise la mission.";
