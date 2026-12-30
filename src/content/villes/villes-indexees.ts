// SOURCE UNIQUE de vérité : villes dont la page /fr/implantations/<région>/<ville>
// est INDEXÉE par les moteurs (décision de la direction, 18/11/2026).
//
// Pages locales indexées au total : 72 = 1 hub France + 18 régions + 53 villes (quatre villes ajoutées le
// 2026-12-03 : leur fiche passe la porte de qualité avec au moins 250 mots propres).
// Toutes les autres pages ville et toutes les pages service × ville
// (`*/par-ville/<ville>`) restent EN LIGNE, en `noindex, follow`, hors sitemaps :
// aucune suppression, aucun changement d'URL.
//
// RÈGLE DE LA LISTE : commune de toute taille dont la fiche locale passe la porte
// de qualité (`villePasseLaPorte`, `qualite-indexation.ts`).
// Les communes de 100 000 habitants ou plus (recensement INSEE porté par
// `data/*.ts`) restent toutes dans la liste. Pas d'Ajaccio : la page Corse suffit.
//
// Cette liste est lue par `isVilleIndexable()` (core.ts), donc par : le meta
// robots des pages ville, les sitemaps villes et images, l'outil site-explorer et,
// via `src/generated/indexable-villes.ts` (régénéré par
// `pnpm tsx scripts/gen-indexable-villes.ts`), l'en-tête Edge X-Robots-Tag.
//
// RÈGLE DE COMMUNICATION : Grenoble est le siège d'Axion-IA.com et n'est jamais
// cachée. Chaque texte parle aussi de toute la France : la page de Grenoble existe
// et reste visible, mais Grenoble n'est pas mise en avant au détriment des autres villes.
//
// Retour arrière : revert de ce fichier (et du fichier généré).
// Edge-safe : littéral pur, aucun import.

export const VILLES_INDEXEES_SLUGS: ReadonlyArray<string> = [
  // Île-de-France
  "paris",
  "saint-denis",
  "boulogne-billancourt",
  "montreuil",
  "argenteuil",
  "asnieres-sur-seine",
  "aubervilliers",
  "aulnay-sous-bois",
  "colombes",
  "courbevoie",
  // Provence-Alpes-Côte d'Azur
  "marseille",
  "nice",
  "cannes",
  "toulon",
  "aix-en-provence",
  "avignon",
  // Auvergne-Rhône-Alpes
  "lyon",
  "saint-etienne",
  "villeurbanne",
  "grenoble",
  "clermont-ferrand",
  "annecy",
  "romans-sur-isere",
  "saint-chamond",
  "montelimar",
  // Occitanie
  "toulouse",
  "montpellier",
  "nimes",
  "perpignan",
  // Pays de la Loire
  "nantes",
  "angers",
  "le-mans",
  // Grand Est
  "strasbourg",
  "reims",
  "metz",
  "mulhouse",
  "nancy",
  // Nouvelle-Aquitaine
  "bordeaux",
  "limoges",
  "poitiers",
  // Hauts-de-France
  "lille",
  "amiens",
  "dunkerque",
  "tourcoing",
  // Bretagne
  "rennes",
  "brest",
  // Normandie
  "le-havre",
  "rouen",
  "caen",
  // Bourgogne-Franche-Comté
  "dijon",
  "besancon",
  // Centre-Val de Loire
  "tours",
  "orleans",
];

/** Pour les accès O(1). */
export const VILLES_INDEXEES: ReadonlySet<string> = new Set(VILLES_INDEXEES_SLUGS);

/**
 * Villes dont la page existe et est indexée, mais qui ne sont JAMAIS citées dans le
 * maillage national. VIDE depuis le 28/12/2026 (décision du propriétaire, qui remplace
 * la règle du 18/11/2026) : la ville du siège est citée parmi les autres, sans insister
 * (voir `siegeJamaisEnTeteNiSeul`). Le mécanisme est gardé.
 */
export const VILLES_HORS_MAILLAGE: ReadonlySet<string> = new Set<string>();

/** True si la ville peut être citée dans les listes de maillage des AUTRES pages. */
export function estCitableDansLeMaillage(slug: string): boolean {
  return !VILLES_HORS_MAILLAGE.has(slug);
}

/** La ville du siège, dans les listes de villes. */
export const VILLE_DU_SIEGE = "grenoble";

/**
 * Règle d'affichage du 28/12/2026 : dans une liste de villes, le siège n'est ni en tête ni
 * seul. En tête, il passe juste après la première ville (le reste garde son ordre) ; seul,
 * il n'est pas listé. À appliquer AVANT de couper la liste.
 */
export function siegeJamaisEnTeteNiSeul<T>(
  liste: ReadonlyArray<T>,
  slugDe: (element: T) => string,
): T[] {
  const [premier, second, ...reste] = liste;
  if (premier === undefined || slugDe(premier) !== VILLE_DU_SIEGE) return [...liste];
  return second === undefined ? [] : [second, premier, ...reste];
}
