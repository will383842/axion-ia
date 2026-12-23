// G9-3 : filet de lecture des slugs renommés.
// src/proxy.ts redirige ancien -> nouveau slug. Si la base porte encore l'ancien (renommage non
// appliqué, bascule de conteneurs), une URL à nouveau slug doit quand même trouver la fiche.
// Aucune redirection ici : donc aucune boucle avec les 301 du proxy.
import { SLUG_HISTORIQUE } from "./redirections-g9-3";

/**
 * Lit la ligne par `slug` ; à défaut, en français seulement, relit avec l'ancien slug.
 * `filet` vaut true quand la ligne vient de l'ancien slug : l'appelant continue alors
 * d'écrire le slug demandé (le nouveau) dans ses URL, jamais l'ancien.
 */
export async function lireAvecFiletSlug<T>(
  locale: string,
  slug: string,
  lire: (slugLu: string) => Promise<T>,
): Promise<{ ligne: T; filet: boolean }> {
  const directe = await lire(slug);
  if (directe || locale !== "fr" || !Object.hasOwn(SLUG_HISTORIQUE, slug)) {
    return { ligne: directe, filet: false };
  }
  const ancienne = await lire(SLUG_HISTORIQUE[slug] as string);
  return ancienne ? { ligne: ancienne, filet: true } : { ligne: directe, filet: false };
}
