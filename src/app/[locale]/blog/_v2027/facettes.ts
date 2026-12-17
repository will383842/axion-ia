import type { Metadata } from "next";
import { FACETTES_2027, SEUIL_FACETTE, type TypeFacette2027 } from "@/content/contenu-2027/blog";
import type { BlogPost, IndexationTier } from "@/content/blog/types";
import { resolveTier } from "@/content/blog";
import { metaFacette2027 } from "./meta-2027";
import type { CarteArticle2027 } from "./commun";

/** Carte d'un article de fichier (facettes) : titre et chapô du français, jamais modifiés. */
export function carteDepuisPost(p: BlogPost): CarteArticle2027 {
  return {
    slug: p.slug,
    titre: p.fr.title,
    chapo: p.fr.excerpt,
    publieLe: p.publishedAt,
    majLe: p.updatedAt ?? null,
    lecture: p.readingTime,
    categorySlug: null,
    route: "blog",
    indexable: resolveTier(p) === "tier-1-indexable",
  };
}

/** Une facette n'est indexable que si elle compte au moins SEUIL_FACETTE articles de premier niveau. */
export function facetteIndexable(posts: ReadonlyArray<BlogPost>): boolean {
  const premier: IndexationTier = "tier-1-indexable";
  return posts.filter((p) => resolveTier(p) === premier).length >= SEUIL_FACETTE;
}

export function titreFacette(type: TypeFacette2027, nom: string): string {
  return `${FACETTES_2027[type].h1(nom)} · articles du blog`;
}

/** Métadonnées d'une facette : mêmes adresses et hreflang que l'ancienne page, `noindex, follow` sous le seuil. */
export async function metaFacette(opts: {
  type: TypeFacette2027;
  chemin: string;
  nom: string;
  posts: ReadonlyArray<BlogPost>;
  alternates: { fr: string; en?: string };
}): Promise<Metadata> {
  return metaFacette2027({
    chemin: opts.chemin,
    titre: titreFacette(opts.type, opts.nom),
    description: `Les articles du blog Axion-IA.com classés « ${opts.nom} » : ce que l’IA change, par où commencer et ce qu’il faut vérifier.`,
    alternates: opts.alternates,
    indexable: facetteIndexable(opts.posts),
  });
}
