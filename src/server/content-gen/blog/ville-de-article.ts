/**
 * Ville dont parle réellement un article de blog (lien retour vers la page ville).
 *
 * `Article.mentionedCities` liste toute ville citée dans le corps, faux positifs compris :
 * son premier élément n'est pas « la » ville de l'article. On lit donc la ville dans le
 * TITRE ; à défaut, dans le SLUG, mais seulement si `mentionedCities` la corrobore (un slug
 * contient des mots courants : « nice »). Plusieurs villes, ou aucune preuve → `null`
 * (aucun lien en cas de doute). Fonction pure.
 */

import { lireVilles } from "./questions-liees";

export interface EntreeVilleArticle {
  readonly slug: string;
  readonly title: string;
  readonly mentionedCities: readonly string[];
}

export function villeDeLArticle({
  slug,
  title,
  mentionedCities,
}: EntreeVilleArticle): string | null {
  const dansTitre = lireVilles(title).villes;
  if (dansTitre.size === 1) return [...dansTitre][0] ?? null;
  if (dansTitre.size > 1) return null;

  // Le slug est en minuscules : on remet une majuscule à chaque mot pour la lecture des noms.
  const slugLisible = slug
    .split("-")
    .map((m) => m.charAt(0).toUpperCase() + m.slice(1))
    .join(" ");
  const dansSlug = [...lireVilles(slugLisible).villes];
  if (dansSlug.length !== 1) return null;
  const ville = dansSlug[0] ?? null;
  return ville && mentionedCities.includes(ville) ? ville : null;
}
