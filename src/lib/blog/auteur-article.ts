/**
 * Auteur affiché des articles du blog — décision de Williams (02/12/2026) : les articles ne
 * sont plus signés par le personnage « Manon » ; l'auteur est Williams Jullin.
 *
 * Identité dérivée du SSOT `FOUNDER` (lib/brand.ts), jamais recopiée : le nom, la fiche
 * `/equipe/williams`, le `@id` Person et le `sameAs` LinkedIn sont ceux déjà utilisés
 * ailleurs sur le site pour lui. La donnée `Article.author` en base n'est pas modifiée.
 */
import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";

export const AUTEUR_ARTICLE = {
  nom: FOUNDER.fullName,
  slug: FOUNDER.slug,
  /** Chemin interne (sans préfixe de langue) de la fiche : `/equipe/williams`. */
  chemin: FOUNDER.pagePath,
} as const;

/** Slug d'auteur d'une signature : la fiche du fondateur, sinon le nom en minuscules (articles historiques). */
export function slugAuteurArticle(author: string): string {
  return author === FOUNDER.fullName ? FOUNDER.slug : author.toLowerCase();
}

/** Nœud `author` du BlogPosting : Person, nom, URL de sa fiche, `sameAs` LinkedIn. */
export function auteurArticleJsonLd(): Record<string, unknown> {
  return {
    "@type": "Person",
    "@id": FOUNDER_PERSON_ID,
    name: FOUNDER.fullName,
    url: founderUrl(),
    sameAs: [FOUNDER.linkedin],
  };
}
