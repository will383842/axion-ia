/**
 * En-têtes de cache des images. Une URL versionnée (`v=` égal à la version courante) ne change
 * jamais de contenu : cache d'un an, immuable. Sans version, la même URL peut changer : un jour
 * chez le navigateur, une semaine en CDN, avec revalidation en tâche de fond.
 */

/** À incrémenter à chaque changement de rendu : toutes les URL d'image changent, les caches aussi. */
export const IMAGES_VERSION = "1";

/**
 * Version propre aux cartes d'aperçu par page (`/api/og/carte/page/…`). Passée à « 2 » le 22/12/2026 :
 * les cartes de plusieurs pages ont changé (harmonisation des cartes de partage), leurs URL changent
 * donc, sans toucher aux autres images (cartes signées, kit, cartes à contenu fixe) qui restent à
 * `IMAGES_VERSION`. Passée à « 3 » le 24/12/2026 : l'étiquette « Événement » a été retirée de cinq
 * pages (/appel, /journee-ia, /podcast, restauration et hôtellerie, /politique-deplacement).
 */
export const VERSION_CARTES_PAGE = "3";

export const CACHE_VERSIONNE = "public, max-age=31536000, immutable";
export const CACHE_NON_VERSIONNE =
  "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";

export const estVersionnee = (v: string | null | undefined): boolean => v === IMAGES_VERSION;

export const estVersionneeCartePage = (v: string | null | undefined): boolean =>
  v === VERSION_CARTES_PAGE;

export function enTetesCache(versionnee: boolean): Record<string, string> {
  return { "Cache-Control": versionnee ? CACHE_VERSIONNE : CACHE_NON_VERSIONNE };
}
