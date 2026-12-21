/**
 * Photos du fondateur dans la galerie : HORS de Google, de Google Images et sans
 * téléchargement (décision du propriétaire, 21/12/2026).
 *
 * Règle PAR PRÉFIXE de slug, pour couvrir les 14 fiches d'aujourd'hui, leurs slugs EN
 * et les photos à venir sans toucher une liste :
 *  - `williams-jullin-…`            (photos importées avec le régime « tous droits réservés ») ;
 *  - `axion-ia-williams-jullin-…`   (les 7 photos historiques, `public/images/`).
 *
 * Effets (chacun lit CETTE fonction, jamais une copie du motif) :
 *  - fiche : `noindex` ; hors des deux plans du site d'images, de llms.txt, du hub et des
 *    blocs « images liées » ; la page reste en 200 ;
 *  - fichiers : `X-Robots-Tag: noindex` (route `/image-bank/…`, `next.config.ts` pour
 *    `public/images/…`) ; jamais bloqués dans robots.txt, Google doit lire l'en-tête ;
 *  - fiche : ni bouton de téléchargement, ni lien `…/telecharger` (la route répond 404),
 *    ni `license` / `acquireLicensePage` / `isAccessibleForFree` dans le JSON-LD.
 *
 * Ne concerne NI la fiche /fr/equipe/williams, NI la page presse, NI les images d'équipe :
 * leurs slugs ne portent pas ces préfixes (`axion-ia-fondateur-williams-jullin-…` non plus).
 * Aucune donnée en base, aucune suppression. Retour arrière : vider `PREFIXES_PHOTOS_FONDATEUR`.
 *
 * Edge-safe : fonctions pures, aucun import.
 */

export const PREFIXES_PHOTOS_FONDATEUR: ReadonlyArray<string> = [
  "williams-jullin-",
  "axion-ia-williams-jullin-",
];

/** Vrai si ce slug (FR ou EN) est celui d'une photo du fondateur cachée de Google. */
export function slugEstPhotoFondateurHorsGoogle(slug: string | null | undefined): boolean {
  return typeof slug === "string" && PREFIXES_PHOTOS_FONDATEUR.some((p) => slug.startsWith(p));
}

/**
 * Vrai si le fichier (`images/axion-ia-williams-jullin-x.webp`, `/images/…`, URL absolue,
 * avec ou sans `?v=`) est celui d'une photo du fondateur. Seul le nom du fichier compte.
 */
export function fichierEstPhotoFondateurHorsGoogle(chemin: string | null | undefined): boolean {
  if (typeof chemin !== "string") return false;
  const sansRequete = chemin.split(/[?#]/)[0] ?? "";
  const nom = sansRequete.slice(sansRequete.lastIndexOf("/") + 1);
  return slugEstPhotoFondateurHorsGoogle(nom);
}

/**
 * Une image est cachée si le slug d'UNE de ses traductions (FR, EN…), son slug canonique ou
 * son fichier porte un préfixe : un slug EN différent du FR ne la fait donc pas réapparaître.
 */
export function imageEstPhotoFondateurHorsGoogle(image: {
  slug?: string | null;
  slugCanonique?: string | null;
  filePath?: string | null;
  translations?: ReadonlyArray<{ slug?: string | null }> | null;
}): boolean {
  return (
    slugEstPhotoFondateurHorsGoogle(image.slug) ||
    slugEstPhotoFondateurHorsGoogle(image.slugCanonique) ||
    fichierEstPhotoFondateurHorsGoogle(image.filePath) ||
    (image.translations ?? []).some((t) => slugEstPhotoFondateurHorsGoogle(t.slug))
  );
}

/** Valeur de l'en-tête posé sur leurs fichiers. */
export const X_ROBOTS_FICHIER_PHOTO_FONDATEUR = "noindex";
