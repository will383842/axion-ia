/**
 * Phrases et raisons de refus du clic « Je prends cette demande ». Module PUR (aucune dépendance serveur) : le moteur
 * (`garde-clic.ts`) et les textes de l'espace apporteur (`textes-garde.ts`) les lisent ici, une seule fois.
 */
export const MESSAGE_APRES_HEURE =
  "L'offre est terminée : Axion-IA.com s'occupe de cette demande. Une question ? Répondez à l'e-mail reçu.";
export const MESSAGE_DEJA = "Vous avez déjà pris cette demande.";
export const MESSAGE_REFUS = "Cette réponse n'a pas pu être enregistrée.";
export const MESSAGE_NON_RESERVABLE =
  "Cette demande ne peut pas être prise ici : Axion-IA.com s'en occupe.";

/** Toutes les raisons de refus que le moteur peut rendre. Ajouter une raison ici fait échouer le test de `garde-actions`. */
export const RAISONS_REFUS = ["apres_heure", "refus", "indisponible", "non_reservable"] as const;
export type Raison = (typeof RAISONS_REFUS)[number];
