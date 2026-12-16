/** Motifs proposés à l'écran d'effacement des avis d'une personne (jamais de texte libre). */
export const MOTIFS_EFFACEMENT_AVIS = [
  "demande_de_la_personne",
  "retrait_du_consentement",
  "avis_depose_par_erreur",
  "autre",
] as const;
export type MotifEffacementAvis = (typeof MOTIFS_EFFACEMENT_AVIS)[number];

/** Phrase à saisir pour confirmer l'effacement (module sans dépendance serveur : importable côté client). */
export const CONFIRMATION_EFFACEMENT_AVIS = "EFFACER LES AVIS";
