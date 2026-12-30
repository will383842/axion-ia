/** Rappel court, lisible du seul serveur : « réponse » ou « réponse:SIRET ». Jamais dans l'adresse. */
export const COOKIE_VERIFICATION = "verification_entreprise";
export const COOKIE_VERIFICATION_SECONDES = 60;

/** Textes de « Vérifier une entreprise » : la réponse ne dit jamais pourquoi ni par qui. */
export const TEXTES_VERIFIER = {
  titre: "Vérifier une entreprise",
  siret: "Numéro SIRET (14 chiffres)",
  bouton: "Vérifier",
  attente: "La réponse arrive en quelques secondes : appuyez une seule fois.",
  numeroVerifie: "Numéro vérifié :",
  reponses: {
    disponible:
      "Disponible à cet instant. Rien n'est réservé : seule votre déclaration réserve l'entreprise, et nous la vérifions à sa réception.",
    non_disponible: "Non disponible. Une question ? Écrivez à contact@axion-ia.com.",
    deja_a_vous: "Déjà à vous.",
    siret: "Numéro SIRET invalide : vérifiez les 14 chiffres.",
    plafond: "Vous ne pouvez pas faire d'autre vérification pour le moment. Revenez demain.",
    emprunt: "Cette action doit être faite par l'apporteur lui-même.",
    indisponible: "La vérification n'a pas pu être faite. Réessayez plus tard.",
  },
} as const;
