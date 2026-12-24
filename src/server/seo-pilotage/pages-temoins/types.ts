/** Pages témoins comparées à chaque mise en ligne (G6). Des chemins publics et des nombres seulement. */

export const CLE_RELEVE_TEMOINS = "seo:pages-temoins";
/** Petite ligne réécrite à chaque passage (la grosse ne l'est qu'à chaque nouvelle version du site). */
export const CLE_VERIF_TEMOINS = "seo:pages-temoins-verif";
/** Pages illisibles à partir desquelles on doute de la mesure : une PART des témoins, au moins 3. */
export const PART_ILLISIBLES = 0.1;
export const PLANCHER_ILLISIBLES = 3;
/** Passages sur une même version avant d'écrire le relevé malgré les illisibles (pages lentes pour de bon). */
export const ESSAIS_MAX = 3;
export const EXEMPLES_MAX = 10;

/** Ce qu'on retient d'une page : de quoi comparer, rien de plus. */
export interface PageTemoin {
  /** Code HTTP ; `null` = page illisible (réseau, délai). */
  readonly s: number | null;
  readonly t: string;
  /** Chemin de l'adresse canonique ; `null` = absente. */
  readonly c: string | null;
  /** noindex (balise ou en-tête). */
  readonly n: boolean;
  /** Types JSON-LD, sans doublon. */
  readonly j: ReadonlyArray<string>;
}

export const GENRES_ECART = ["statut", "robots", "canonique", "jsonld", "titre_vide"] as const;
export type GenreEcart = (typeof GENRES_ECART)[number];

export interface Ecart {
  readonly chemin: string;
  readonly genre: GenreEcart;
}

export interface Comparaison {
  readonly comparees: number;
  readonly parGenre: Readonly<Record<GenreEcart, number>>;
  readonly regressions: number;
  /** Chemins en régression (relus une seconde fois avant d'être retenus). */
  readonly touchees: ReadonlyArray<string>;
  readonly exemples: ReadonlyArray<Ecart>;
}

export interface ReleveTemoins {
  readonly sha: string;
  readonly releveLe: string;
  /** Chemin → relevé. */
  readonly pages: Readonly<Record<string, PageTemoin>>;
  /** Gabarit à motif → chemin retenu, pour comparer la même page d'une version à l'autre. */
  readonly motifs: Readonly<Record<string, string>>;
  /** Comparaison avec la version précédente ; `null` à l'amorçage. */
  readonly dernier: null | {
    readonly precedentSha: string;
    readonly comparaison: Comparaison;
    readonly illisibles: number;
    readonly alerte: boolean;
  };
}

export interface VerifTemoins {
  readonly verifieLe: string;
  readonly sha: string | null;
  readonly motif: string;
  /** Passages sur cette version restés sans relevé (illisibles en masse). */
  readonly essais?: number;
}
