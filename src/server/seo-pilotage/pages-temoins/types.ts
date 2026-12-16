/** 200 pages témoins comparées à chaque mise en ligne (G6). Des chemins publics et des nombres seulement. */

export const CLE_RELEVE_TEMOINS = "seo:pages-temoins";
/** Petite ligne réécrite à chaque passage (la grosse n'est réécrite qu'à chaque nouvelle version du site). */
export const CLE_VERIF_TEMOINS = "seo:pages-temoins-verif";
export const NB_TEMOINS = 200;
/** Régressions à partir desquelles on alerte : un ou deux écarts isolés se voient dans l'écran, sans réveiller. */
export const SEUIL_ALERTE = 3;
export const EXEMPLES_MAX = 10;

/** Ce qu'on retient d'une page : de quoi comparer, rien de plus. */
export interface PageTemoin {
  /** Code HTTP ; `null` = page illisible (réseau, délai). */
  readonly s: number | null;
  /** Titre (200 caractères au plus). */
  readonly t: string;
  /** Chemin de l'adresse canonique ; `null` = absente. */
  readonly c: string | null;
  /** noindex (balise ou en-tête). */
  readonly n: boolean;
  /** Types JSON-LD, triés, sans doublon. */
  readonly j: ReadonlyArray<string>;
}

export const GENRES_ECART = [
  "statut",
  "robots",
  "canonique",
  "jsonld",
  "titre_vide",
  "titre_change",
] as const;
export type GenreEcart = (typeof GENRES_ECART)[number];
/** Les écarts qui comptent comme une RÉGRESSION (le changement de titre est seulement compté). */
export const GENRES_REGRESSION: ReadonlyArray<GenreEcart> = [
  "statut",
  "robots",
  "canonique",
  "jsonld",
  "titre_vide",
];

export interface Ecart {
  readonly chemin: string;
  readonly genre: GenreEcart;
}

export interface Comparaison {
  readonly comparees: number;
  /** Pages relevées avant et illisibles après (réseau, délai) : comptées à part, jamais une régression. */
  readonly illisibles?: number;
  readonly parGenre: Readonly<Record<GenreEcart, number>>;
  readonly regressions: number;
  readonly exemples: ReadonlyArray<Ecart>;
}

export interface ReleveTemoins {
  readonly sha: string;
  readonly releveLe: string;
  readonly pages: Readonly<Record<string, PageTemoin>>;
  /** Comparaison avec la version précédente ; `null` à l'amorçage (aucune version avant). */
  readonly dernier: null | {
    readonly precedentSha: string;
    readonly comparaison: Comparaison;
    readonly alerte: boolean;
  };
}

export interface VerifTemoins {
  readonly verifieLe: string;
  readonly sha: string | null;
  /** Dernier motif de saut ou d'échec (« meme_version », « sha_illisible »…). */
  readonly motif: string;
}
