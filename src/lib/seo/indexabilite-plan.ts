/**
 * Indexabilité des pages déclarées dans les plans du site : UNE fonction par type, lue par la page
 * ET par le plan (audit Search Console du 07/12/2026 : 28 études de cas masquées restaient au plan
 * d'images du blog, `/fr/livres` en `noindex` figurait dans `pages.xml`).
 *
 * Pas d'import serveur ici : le module est pur, donc testable sans base.
 */
import { AFFICHES_IA_OUVERTE } from "@/content/affiches";
import { livresPublies } from "@/content/livres";
import { catalogueOuvert } from "@/lib/refonte/catalogue-ouvert";
import { REFONTE, type ChoixRefonte } from "@/lib/refonte/pages";
import {
  isRoutableArticleSlug,
  resolveArticleRoute,
} from "@/server/content-gen/blog/resolve-article-route";

import {
  BLOG_SITEMAP_MIN_QUALITY_SCORE,
  WHERE_ARTICLE_DANS_LE_PLAN_BLOG,
} from "./indexabilite-article";

/** Plancher de qualité du plan blog : défini dans la règle unique `indexabilite-article`. */
export { BLOG_SITEMAP_MIN_QUALITY_SCORE };

/**
 * Filtre base de données commun au plan blog et au plan d'images du blog : la règle unique page ↔ plan
 * (`indexabilite-article` : plancher de qualité pour les articles publiés depuis la barrière, articles
 * existants conservés).
 */
export const ARTICLE_PLAN_BLOG_WHERE = {
  status: "published",
  ...WHERE_ARTICLE_DANS_LE_PLAN_BLOG,
} as const;

/**
 * Un article déjà retenu par `ARTICLE_PLAN_BLOG_WHERE` entre-t-il au plan ? Slug routable et étude
 * de cas non masquée par le contrôle d'honnêteté (`slugsCasNonConformes`).
 */
export function articleEstAuPlanBlog(slug: string, casMasques: ReadonlySet<string>): boolean {
  return isRoutableArticleSlug(slug) && !casMasques.has(slug);
}

/** Segment d'URL canonique d'un article du plan (`blog` ou `guides`). */
export function segmentArticleAuPlan(
  slug: string,
  templateVariant: string | null,
): "blog" | "guides" {
  return resolveArticleRoute({ isNews: false, slug, templateVariant }) === "guides"
    ? "guides"
    : "blog";
}

/** `/fr/livres` est indexable tant qu'au moins un livre est en vente (même règle que la page). */
export function pageLivresIndexable(): boolean {
  return livresPublies().length > 0;
}

/**
 * Pages statiques dont l'indexabilité dépend d'une condition : clé de `routing.pathnames` →
 * fonction lue par la page ET par la boucle de `buildPagesSitemap`. Une page `noindex` n'entre
 * jamais dans `pages.xml`. Ajouter une page conditionnelle = ajouter une ligne ici.
 */
export const INDEXABILITE_PAGES_STATIQUES: Readonly<Record<string, () => boolean>> = {
  "/affiches-ia": () => AFFICHES_IA_OUVERTE,
  // Clé fermée : la page renvoie vers /fr/formations, une redirection n'entre pas au plan.
  "/catalogue": catalogueOuvert,
  "/livres": pageLivresIndexable,
  // Refonte 2027 : la page répond 404 tant que la clé est « ancienne » (aperçu admin seulement).
  "/plan-du-site": () => (REFONTE.pages["plan-du-site"] as ChoixRefonte) === "nouvelle",
  // « Retrouvez Axion-IA.com » : clé `retrouvez` absente de `pages.ts` (réservé) ; au plan seulement quand elle vaudra « nouvelle ».
  "/retrouvez": () =>
    ((REFONTE.pages as Record<string, string>)["retrouvez"] ?? "ancienne") === "nouvelle",
};

/** Faux si la page statique est connue comme non indexable ; vrai sinon. */
export function pageStatiqueAuPlan(cle: string): boolean {
  const regle = INDEXABILITE_PAGES_STATIQUES[cle];
  return regle ? regle() : true;
}
