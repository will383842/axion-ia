// Choix communs de l'article v2027, lus par la PAGE PUBLIQUE (`blog/[slug]/page.tsx`) ET par
// l'aperçu de la console des contenus (`features/console-contenus/fiche`). Une seule source :
// la console ne recopie ni le choix du gabarit, ni la signature, ni la photo.
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";
import { altImageArticle } from "@/lib/image-alt-fr";
import { gabaritPourJob, type GabaritArticle } from "@/server/content-gen/blog/gabarits";
import type { BlogArticleView } from "@/server/content-gen/blog/loader";

/** Signature visible : Williams Jullin (décision du 02/12). */
export function auteurArticle2027(loc: "fr" | "en") {
  const byline = bylineAuteurArticle(loc);
  return {
    nom: byline.nom,
    href: byline.href,
    role: "Fondateur d’Axion-IA.com",
    avatarUrl: byline.avatarUrl,
  };
}

/** Photo de l'article (ou null : l'illustration de rubrique prend le relais dans le gabarit). */
export function photoArticle2027(view: BlogArticleView, loc: "fr" | "en") {
  if (!view.featuredImage) return null;
  return {
    src: view.featuredImage,
    alt: altImageArticle(view.featuredImageAlt, view.title, loc),
    photographerName: view.photographerName,
    photographerUrl: view.photographerUrl,
    largeur: view.featuredImageWidth,
    hauteur: view.featuredImageHeight,
  };
}

/**
 * Gabarit de l'article : `undefined` si le drapeau BLOG_GABARITS_V2 est éteint (rendu d'avant).
 * Le modèle du titre (`inputPayload`) d'abord, puis le type de contenu, puis le corps et le titre.
 */
export function gabarit2027(
  job: { contentType?: GabaritJob["contentType"]; inputPayload?: unknown } | null,
  html: string,
  titre: string,
): GabaritArticle | undefined {
  return gabaritsV2Actifs() ? gabaritPourJob(job, html, titre) : undefined;
}

type GabaritJob = NonNullable<Parameters<typeof gabaritPourJob>[0]>;
