// Pages publiques qui portent le bloc « avis collaborateurs » (lot L7) : liste unique, lue par le
// bloc (lien) et par la console (revalidation, lot L6). Fichier PUR.
// Texte public : « collaborateur », jamais « apporteur d'affaires ».

/** Chemins (préfixés locale) à revalider quand un avis collaborateur change. */
export const PAGES_AVEC_AVIS_COLLABORATEURS: readonly string[] = [
  "/fr/apporteur-affaires",
  "/fr/apporteur-affaires-independant-formation-ia-entreprise",
  "/fr/devenir-commercial-ia",
  "/fr/carrieres",
];

/** Gabarit dynamique des offres d'emploi, à revalider avec `revalidatePath(chemin, "page")`. */
export const GABARIT_OFFRE_EMPLOI = "/fr/carrieres/[slug]";

/** Tag de cache des lectures publiques d'avis collaborateurs. */
export const TAG_AVIS_COLLABORATEURS = "avis-collaborateurs";

/** Mention obligatoire sous chaque avis collaborateur (transparence sur l'intérêt, plan §6.7). */
export const MENTION_COLLABORATEUR = "Collaborateur indépendant, rémunéré à la commission";
