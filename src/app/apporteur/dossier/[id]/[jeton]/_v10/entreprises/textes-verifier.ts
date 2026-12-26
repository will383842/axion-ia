/** Textes de « Vérifier une entreprise » : la réponse ne dit jamais pourquoi ni par qui. */
export const TEXTES_VERIFIER = {
  titre: "Vérifier une entreprise",
  siret: "Numéro SIRET (14 chiffres)",
  bouton: "Vérifier",
  reponses: {
    disponible: "Disponible.",
    non_disponible: "Non disponible.",
    deja_a_vous: "Déjà à vous.",
    siret: "Numéro SIRET invalide : vérifiez les 14 chiffres.",
    plafond: "Vous ne pouvez pas faire d'autre vérification pour le moment. Revenez demain.",
    indisponible: "La vérification n'a pas pu être faite. Réessayez plus tard.",
  },
} as const;
