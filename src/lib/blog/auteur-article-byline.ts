/**
 * Signature visible des guides et des actualités (décision de Williams, 02/12/2026) : Williams
 * Jullin. Fichier à part de `auteur-article.ts` pour que les gabarits qui n'ont besoin que du
 * slug ne tirent pas la fiche (`williams-person`) dans leur graphe d'imports.
 */
import { FOUNDER } from "@/lib/brand";
import { WILLIAMS_PHOTO } from "@/lib/seo/williams-person";

/** Données visibles de la signature (guides, actualités) : aucune lecture en base, aucun JS client. */
export interface BylineAuteurArticle {
  readonly nom: string;
  readonly slug: string;
  readonly href: string;
  readonly avatarUrl: string;
  readonly linkedinUrl: string;
  readonly bio: string;
}

export function bylineAuteurArticle(locale: "fr" | "en"): BylineAuteurArticle {
  return {
    nom: FOUNDER.fullName,
    slug: FOUNDER.slug,
    href: FOUNDER.pagePath,
    avatarUrl: WILLIAMS_PHOTO,
    linkedinUrl: FOUNDER.linkedin,
    bio: locale === "fr" ? FOUNDER.jobTitleFr : FOUNDER.jobTitleEn,
  };
}
