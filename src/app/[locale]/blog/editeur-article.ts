import { BRAND, FOUNDER } from "@/lib/brand";
import { auteurArticleJsonLd, slugAuteurArticle } from "@/lib/blog/auteur-article";
import { buildBrandLogoImageObject, SITE_URL } from "@/lib/seo";

/**
 * Éditeur explicite des articles (GEO-F, ticket 4477, point C58). Même `@id` que
 * l'Organization du site : l'entité fusionne, rien n'est dupliqué. Nom, adresse et logo sont
 * répétés ici pour les lecteurs qui ne rapprochent pas les blocs JSON-LD de la page.
 */
export function editeurArticleJsonLd() {
  return {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: `${BRAND.name}.com`,
    url: SITE_URL,
    logo: buildBrandLogoImageObject(),
  } as const;
}

/**
 * Pose l'éditeur explicite sur le nœud d'un article. Si l'article est signé du fondateur
 * (« Williams Jullin », ou « Will » sur les articles historiques), `author` est le `Person`
 * complet de Williams Jullin ; une autre signature garde son propre auteur.
 */
export function avecEditeurEtAuteur(
  noeud: Readonly<Record<string, unknown>>,
  signature: string,
  locale: "fr" | "en",
): Record<string, unknown> {
  const slug = slugAuteurArticle(signature);
  const duFondateur = slug === FOUNDER.slug || slug === "will";
  return {
    ...noeud,
    ...(duFondateur ? { author: auteurArticleJsonLd(locale) } : {}),
    publisher: editeurArticleJsonLd(),
  };
}
