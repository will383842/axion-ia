/**
 * Données du centre d'aide v2027 : l'ancien lecteur (`listHelpArticles`, base ou texte en dur selon `HELP_BACKEND_UNIFIED`,
 * inchangé) + la surcouche `contenu-2027.ts`. Lecture seule, aucune écriture.
 */
import { listHelpArticles, type HelpArticleView } from "@/lib/help-articles/reader";
import { slugify } from "@/lib/slug";

import { CORRECTIONS_AIDE } from "./contenu-2027";

export interface ArticleAide {
  readonly slug: string;
  readonly categorie: string;
  readonly categorieSlug: string;
  readonly titre: string;
  readonly extrait: string;
  readonly corps: string;
  readonly lectureMin: number;
}

export interface ThemeAide {
  readonly slug: string;
  readonly nom: string;
  readonly articles: ReadonlyArray<ArticleAide>;
}

export function vueArticle(a: HelpArticleView): ArticleAide {
  const c = CORRECTIONS_AIDE[a.slug];
  const corps = c?.body ?? a.fr.body;
  const mots = corps.trim().split(/\s+/).length;
  return {
    slug: a.slug,
    categorie: a.category,
    categorieSlug: slugify(a.category),
    titre: a.fr.title,
    extrait: c?.excerpt ?? a.fr.excerpt,
    corps,
    lectureMin: Math.max(1, Math.ceil(mots / 200)),
  };
}

export async function articlesAide(): Promise<ArticleAide[]> {
  return (await listHelpArticles()).map(vueArticle);
}

export function themesDe(articles: ReadonlyArray<ArticleAide>): ThemeAide[] {
  const m = new Map<string, { nom: string; articles: ArticleAide[] }>();
  for (const a of articles) {
    const t = m.get(a.categorieSlug);
    if (t) t.articles.push(a);
    else m.set(a.categorieSlug, { nom: a.categorie, articles: [a] });
  }
  return [...m.entries()].map(([slug, t]) => ({ slug, nom: t.nom, articles: t.articles }));
}

/** Paragraphes d'un article : même découpage que l'ancienne page (une phrase = un paragraphe). */
export function paragraphes(corps: string): string[] {
  return corps
    .trim()
    .split(/(?<=\.)\s+(?=[A-ZÀÉÈÔÎ])/)
    .filter(Boolean);
}

/** Quatre autres questions : celles du même thème d'abord, puis les suivantes dans l'ordre du centre. */
export function voirAussi(tous: ReadonlyArray<ArticleAide>, a: ArticleAide): ArticleAide[] {
  const autres = tous.filter((x) => x.slug !== a.slug);
  return [
    ...autres.filter((x) => x.categorieSlug === a.categorieSlug),
    ...autres.filter((x) => x.categorieSlug !== a.categorieSlug),
  ].slice(0, 4);
}
