/**
 * Encarts d'outre-mer de la carte de France (G10).
 *
 * Les cinq départements d'outre-mer (971 à 974, 976) ont leur silhouette simplifiée (cadre 100 × 80, tracé
 * à la main, quelques centaines d'octets chacun) et un lien vers la page de leur région ; les collectivités
 * qui n'ont ni département ni page propre sont une liste de territoires. Module PUR : aucune dépendance serveur.
 */
export interface TerritoireDrom {
  /** Code de département (clé de `CODES_OUTRE_MER`). */
  code: "971" | "972" | "973" | "974" | "976";
  /** Slug de la région (`REGIONS[].slug`) : la page `/fr/implantations/<slug>`. */
  region: string;
  nom: string;
  /** Silhouette dans un cadre 100 × 80. */
  silhouette: string;
}

export const TERRITOIRES_DROM: ReadonlyArray<TerritoireDrom> = [
  {
    code: "971",
    region: "guadeloupe",
    nom: "Guadeloupe",
    silhouette:
      "M30 10C38 6 46 12 46 22L47 36C46 46 40 54 34 58C26 56 22 46 24 34C22 24 24 14 30 10ZM52 26C60 20 72 18 80 24L78 34C74 40 66 44 58 44C54 40 52 34 52 26ZM63 58a8 6 0 1 0 16 0a8 6 0 1 0-16 0Z",
  },
  {
    code: "972",
    region: "martinique",
    nom: "Martinique",
    silhouette:
      "M30 14C38 10 46 16 50 24C54 30 62 30 68 36C74 44 70 54 62 60C54 66 44 62 40 56C36 62 28 62 24 54C28 48 34 44 30 38C24 32 22 20 30 14Z",
  },
  {
    code: "973",
    region: "guyane",
    nom: "Guyane",
    silhouette: "M22 30L36 16L54 12L72 18L82 34L76 52L66 66L50 70L38 62L28 50Z",
  },
  {
    code: "974",
    region: "la-reunion",
    nom: "La Réunion",
    silhouette: "M18 40C20 22 38 12 54 14C72 16 84 30 82 46C80 60 64 68 46 66C28 64 16 54 18 40Z",
  },
  {
    code: "976",
    region: "mayotte",
    nom: "Mayotte",
    silhouette:
      "M40 14C48 12 54 20 52 28L56 36C60 44 54 54 46 56C40 52 42 46 38 42C32 36 36 28 38 22ZM66 30C70 28 74 32 72 38C68 40 64 36 66 30Z",
  },
];

/** Collectivités d'outre-mer sans contour ni page propre : un lien vers l'index des implantations, et un point listé si quelqu'un y travaille. */
export const COLLECTIVITES_OUTRE_MER = [
  { code: "975", nom: "Saint-Pierre-et-Miquelon" },
  { code: "977", nom: "Saint-Barthélemy" },
  { code: "978", nom: "Saint-Martin" },
  { code: "986", nom: "Wallis-et-Futuna" },
  { code: "987", nom: "Polynésie française" },
  { code: "988", nom: "Nouvelle-Calédonie" },
] as const;

export type CodeCollectivite = (typeof COLLECTIVITES_OUTRE_MER)[number]["code"];

/** Lien d'une collectivité : l'index des implantations (aucune page régionale n'existe pour elles). */
export const cheminCollectivite = (): string => "/fr/implantations";

/** Page de la région d'un territoire (existe pour les cinq DROM), page du département en second lien. */
export const cheminRegionDrom = (t: TerritoireDrom): string => `/fr/implantations/${t.region}`;
