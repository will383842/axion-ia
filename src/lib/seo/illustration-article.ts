/**
 * Illustration de rubrique d'un article : URL (relative) et texte alternatif.
 * Remplace les photos Unsplash des cartes du blog et l'image de partage par défaut.
 * Les photos du CONTENU d'un article restent celles de la banque d'images de la marque.
 */
import type { Rubrique } from "@/lib/images/charte";

/** Catégories du blog → rubrique d'illustration ; toute autre catégorie → « generale ». */
const RUBRIQUE_PAR_CATEGORIE: Readonly<Record<string, Rubrique>> = {
  "blog-audits-ia": "audit",
  "blog-formations-ia": "formation",
  "blog-implementations-ia": "automatisation",
  "blog-coaching-1-to-1": "conseil",
  "blog-sites-web-augmentes": "metiers",
};

export function rubriqueDeCategorie(categorySlug: string | null | undefined): Rubrique {
  return (categorySlug && RUBRIQUE_PAR_CATEGORIE[categorySlug]) || "generale";
}

export function urlIllustrationArticle(categorySlug: string | null | undefined): string {
  return `/api/og/article/${rubriqueDeCategorie(categorySlug)}`;
}

export function altIllustrationArticle(libelleCategorie: string | null | undefined): string {
  const rubrique = libelleCategorie?.trim();
  return rubrique
    ? `Illustration verte de la rubrique ${rubrique}, Axion-IA.com.`
    : "Illustration verte du blog, Axion-IA.com.";
}
