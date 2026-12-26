/**
 * Dates de mise à jour MONTRÉES au lecteur (`<time>` visible) sur trois pages dont le JSON-LD
 * disait une autre date (audit SEO/GEO du 22/12/2026, point S5). Une seule source : la page
 * affiche cette constante. L'Observatoire 2027 la rend déjà au `dateModified` de son JSON-LD ;
 * pour l'accessibilité et le centre d'aide, le branchement passe par `DATES_EDITORIALES`
 * (`src/lib/seo/fraicheur.ts`), qui n'est pas encore fait.
 *
 * Aucune date n'est inventée : ce sont celles que les pages affichaient déjà. On ne règle une
 * date que lorsque le contenu de la page change, jamais pour la « rafraîchir ».
 */

/** Déclaration d'accessibilité : « établie le 6 mai 2026 » (texte de la page). */
export const DATE_MAJ_ACCESSIBILITE = "2026-05-06";

/** Articles du centre d'aide, version 2027 (maquette du 19/12/2026). */
export const DATE_MAJ_ARTICLES_AIDE = "2026-12-19";

/** Observatoire de l'IA, version 2027. */
export const DATE_MAJ_OBSERVATOIRE_2027 = "2026-12-19";
