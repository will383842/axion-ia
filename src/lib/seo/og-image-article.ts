/**
 * Choix de l'image de partage d'un article (blog, actualités).
 *
 * 🔴 POURQUOI CE MODULE EXISTE — recensement OG du 2026-08-17.
 *
 * Trois endroits décidaient de l'image de partage d'un article, et aucun ne
 * connaissait les deux autres :
 *
 *   · `/blog/[slug]` prenait `featuredImage` (la hero de l'article) ;
 *   · `/actualites/[slug]` ne passait rien du tout → carte générique ;
 *   · la console écrivait `article_translations.og_image`… que **personne ne
 *     lisait**. Le champ « URL de l'image OG » du formulaire blog était une
 *     commande morte : on pouvait le remplir, l'aperçu ne bougeait pas.
 *
 * 🔑 La hero et l'image de partage ne sont pas la même décision. La hero est
 * ce qu'on voit DANS l'article ; l'image de partage est ce que LinkedIn
 * affiche à quelqu'un qui n'a pas encore cliqué. Les faire coïncider par
 * défaut est raisonnable ; empêcher de les séparer ne l'est pas.
 *
 * L'ordre de priorité est donc : ce qu'un humain a choisi d'abord, la photo de
 * l'article ensuite (F148 : quand elle est affichable), sinon l'illustration de rubrique
 * (la carte générique, gérée par `seo.ts`, reste le dernier filet).
 */

import { photoAffichable, urlUnsplashLargeur } from "@/lib/images/photo-unsplash";
import { urlIllustrationArticle } from "@/lib/seo/illustration-article";
import { OG_IMAGE_LARGEUR, OG_IMAGE_HAUTEUR } from "@/lib/og-format";

/** Ce qu'une source d'article sait de ses images, sans supposer de backend. */
export interface SourcesImageArticle {
  /** Surcharge saisie en console (`ArticleTranslation.ogImage`). */
  readonly ogImage?: string | null;
  /** Dimensions de la surcharge si elles ont été MESURÉES ; jamais devinées. */
  readonly ogImageWidth?: number | null;
  readonly ogImageHeight?: number | null;
  /** Image hero de l'article (`Article.featuredImage`). */
  readonly featuredImage?: string | null;
  /** Dimensions de la hero si elles ont été MESURÉES ; jamais devinées. */
  readonly featuredImageWidth?: number | null;
  readonly featuredImageHeight?: number | null;
  /** Crédit Unsplash (F122) : une photo Unsplash n'est reprise qu'avec le nom ET le lien. */
  readonly photographerName?: string | null;
  readonly photographerUrl?: string | null;
  /**
   * Slug de l'article — sert à retrouver son image de partage rapatriée dans
   * `og-blog-manifest.ts`. Facultatif : sans lui, on saute simplement cette
   * étape et le comportement est celui d'avant le rapatriement.
   */
  readonly slug?: string | null;
  /** Slug de catégorie : choisit l'illustration de rubrique de l'image de partage. */
  readonly categorySlug?: string | null;
}

/**
 * Fragment prêt à être étalé dans `buildProductMetadata`. Vide quand aucune
 * image propre à l'article n'existe — la fabrique retombe alors sur la carte
 * `/api/og`, ce qui reste le comportement de la très grande majorité du site.
 */
export interface FragmentImagePartage {
  readonly ogImage?: string;
  readonly ogImageWidth?: number;
  readonly ogImageHeight?: number;
}

/** Rend une URL absolue : les robots sociaux ne résolvent pas les chemins relatifs. */
function absolutiser(url: string, origine: string): string {
  return url.startsWith("http") ? url : `${origine}${url.startsWith("/") ? "" : "/"}${url}`;
}

/**
 * Résout l'image de partage d'un article.
 *
 * @param sources ce que la base sait de cet article
 * @param origine origine canonique du site (`SITE_URL`)
 */
export function resoudreImagePartageArticle(
  sources: SourcesImageArticle,
  origine: string,
): FragmentImagePartage {
  // 1. La surcharge humaine gagne toujours. Si elle est mesurée, on déclare
  //    ses dimensions ; sinon on n'en déclare aucune (cf. `og-format.ts` :
  //    une dimension inventée est pire qu'une dimension absente).
  const surcharge = sources.ogImage?.trim();
  if (surcharge) {
    const mesuree =
      typeof sources.ogImageWidth === "number" &&
      typeof sources.ogImageHeight === "number" &&
      sources.ogImageWidth > 0 &&
      sources.ogImageHeight > 0;
    return {
      ogImage: absolutiser(surcharge, origine),
      ...(mesuree
        ? {
            ogImageWidth: sources.ogImageWidth as number,
            ogImageHeight: sources.ogImageHeight as number,
          }
        : {}),
    };
  }

  // 2. Sinon la photo de l'article, quand elle existe et qu'elle est affichable (F122 : photo
  //    Unsplash au crédit complet). Servie par Unsplash en 1200 px de large (`w`) ; la hauteur
  //    n'est déclarée que si les dimensions d'origine ont été mesurées (même rapport).
  if (
    sources.featuredImage &&
    photoAffichable(sources.featuredImage, {
      nom: sources.photographerName,
      url: sources.photographerUrl,
    })
  ) {
    const l = sources.featuredImageWidth;
    const h = sources.featuredImageHeight;
    const mesuree = typeof l === "number" && typeof h === "number" && l > 0 && h > 0;
    return {
      ogImage: absolutiser(urlUnsplashLargeur(sources.featuredImage, OG_IMAGE_LARGEUR), origine),
      ...(mesuree
        ? { ogImageWidth: OG_IMAGE_LARGEUR, ogImageHeight: Math.round((OG_IMAGE_LARGEUR * h) / l) }
        : {}),
    };
  }

  // 3. Sinon l'illustration de la rubrique, servie depuis notre domaine en 1200×675
  //    (dimensions connues par construction). Les autres images (chemin local, hôte tiers,
  //    photo Unsplash sans crédit complet) restent sur l'illustration, comme avant.
  return {
    ogImage: absolutiser(urlIllustrationArticle(sources.categorySlug), origine),
    ogImageWidth: OG_IMAGE_LARGEUR,
    ogImageHeight: OG_IMAGE_HAUTEUR,
  };
}
