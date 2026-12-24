/**
 * Types de cible suivis par la mesure d'effets (lot 28). Module PUR.
 *
 * Seul l'`article` est ANNULABLE : son texte vit en base, un retour arrière sait le restaurer.
 * Les autres types vivent dans le code (ou sont rendus depuis lui) : ils sont mesurés, puis une
 * perte confirmée est marquée « à revenir » et signalée. Jamais d'annulation.
 */
/** Page corrigée par une recette (registre des recettes) : mesurée, jamais annulée. */
export const TYPE_PAGE_CORRIGEE = "page_corrigee";

/** Redirection 301 (K10, O8) : `url` = page d'arrivée, `avant.source` = page de départ. */
export const TYPE_REDIRECTION_301 = "redirection_301";

export const TYPES_MESURES = [
  "article",
  "page_statique",
  "faq",
  "connaissance",
  "glossaire",
  "ville",
  "offre_emploi",
  TYPE_PAGE_CORRIGEE,
  // K10 : 301 validée à l'écran, mesurée sur la page d'arrivée. Annulable à la main seulement.
  TYPE_REDIRECTION_301,
] as const;
export type TypeMesure = (typeof TYPES_MESURES)[number];

/**
 * Les types d'avant le registre des recettes. Ils sont lus À PART de `page_corrigee` : les lignes du
 * registre ne prennent jamais leur place dans une lecture bornée.
 */
export const TYPES_HORS_REGISTRE_RECETTES: ReadonlyArray<string> = TYPES_MESURES.filter(
  (t) => t !== TYPE_PAGE_CORRIGEE,
);

export const TYPES_ANNULABLES: ReadonlyArray<string> = ["article"];

export const estMesure = (type: string): boolean =>
  (TYPES_MESURES as ReadonlyArray<string>).includes(type);
export const estAnnulable = (type: string): boolean => TYPES_ANNULABLES.includes(type);

/** Sans passage du robot à J+21 après la mise en ligne : « non_reexploree » (jamais « neutre »). */
export const NON_REEXPLOREE = "non_reexploree";
export const JOURS_ATTENTE_REEXPLORATION = 21;
