/**
 * Illustration de rubrique d'un article : URL (relative) et texte alternatif.
 * Repli des cartes et des en-têtes d'article quand l'article n'a pas de photo, ET image de partage
 * (og:image) de tout article, photo ou non (F122, 19/12/2026 : les nouveaux articles reprennent des
 * photos Unsplash créditées ; l'illustration reste le repli et l'image de partage).
 */
import type { Rubrique } from "@/lib/images/charte";
import type { NomFormat } from "@/lib/images/formats";
import { OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR } from "@/lib/og-format";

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
    ? `Illustration de la rubrique ${rubrique}, Axion-IA.com.`
    : "Illustration du blog, Axion-IA.com.";
}

/** Texte alternatif fixe par rubrique : français, descriptif, 30 à 125 signes (charte § 10). */
const ALT_PAR_RUBRIQUE: Readonly<Record<Rubrique, string>> = {
  generale:
    "Illustration sur fond sombre avec le logo Axion-IA.com et un titre sur l'IA pour les dirigeants.",
  formation:
    "Illustration sur fond sombre avec le logo Axion-IA.com, pour la rubrique Formation du blog.",
  audit: "Illustration sur fond sombre avec le logo Axion-IA.com, pour la rubrique Audit du blog.",
  automatisation:
    "Illustration sur fond sombre avec le logo Axion-IA.com, pour la rubrique Automatisation du blog.",
  conseil:
    "Illustration sur fond sombre avec le logo Axion-IA.com, pour la rubrique Conseil du blog.",
  metiers:
    "Illustration sur fond sombre avec le logo Axion-IA.com, pour la rubrique Métiers du blog.",
  actualite:
    "Illustration sur fond sombre avec le logo Axion-IA.com, pour la rubrique Actualité du blog.",
  ressources:
    "Illustration sur fond sombre avec le logo Axion-IA.com, pour la rubrique Ressources du blog.",
  evenements:
    "Illustration sur fond sombre avec le logo Axion-IA.com, pour la rubrique Événement du blog.",
};

/** Alt descriptif en français de l'illustration d'un article, selon sa catégorie. */
export function altIllustrationParCategorie(categorySlug: string | null | undefined): string {
  return ALT_PAR_RUBRIQUE[rubriqueDeCategorie(categorySlug)];
}

/** Formats servis en plus du 16:9 : segment d'URL → format du système d'images. */
export const FORMATS_ILLUSTRATION_ARTICLE = {
  "4x3": "classique43",
  "1x1": "carre",
} as const satisfies Record<string, NomFormat>;

export interface VarianteIllustration {
  readonly url: string;
  readonly largeur: number;
  readonly hauteur: number;
}

/** Les trois variantes (16:9, 4:3, 1:1), chemins relatifs, dimensions réelles. */
export function variantesIllustrationArticle(
  categorySlug: string | null | undefined,
): readonly VarianteIllustration[] {
  const base = urlIllustrationArticle(categorySlug);
  return [
    { url: base, largeur: OG_IMAGE_LARGEUR, hauteur: OG_IMAGE_HAUTEUR },
    { url: `${base}/4x3`, largeur: 1200, hauteur: 900 },
    { url: `${base}/1x1`, largeur: 1080, hauteur: 1080 },
  ];
}

export const CREDIT_ILLUSTRATION = "Illustration : Axion-IA.com";

/**
 * Tableau JSON-LD `ImageObject` (16:9, 4:3, 1:1) : URL absolues, dimensions réelles, crédit, auteur,
 * mention de droits et licence (métadonnées de licence d'image de Google).
 */
export function imagesJsonLdIllustration(
  categorySlug: string | null | undefined,
  origine: string,
  annee: number = new Date().getFullYear(),
): Array<Record<string, unknown>> {
  const alt = altIllustrationParCategorie(categorySlug);
  const licence = `${origine.replace(/\/+$/, "")}/fr/mentions-legales`;
  return variantesIllustrationArticle(categorySlug).map((v) => {
    const url = `${origine.replace(/\/+$/, "")}${v.url}`;
    return {
      "@type": "ImageObject",
      url,
      contentUrl: url,
      width: v.largeur,
      height: v.hauteur,
      caption: alt,
      creditText: CREDIT_ILLUSTRATION,
      // Illustration dessinée par le site : l'auteur est l'Organization du graphe (champ `creator`
      // conseillé par Google, rapport « Métadonnées d'image »).
      creator: {
        "@type": "Organization",
        "@id": `${origine.replace(/\/+$/, "")}/#organization`,
        name: "Axion-IA.com",
      },
      copyrightNotice: `© ${annee} Axion IA SAS`,
      license: licence,
      acquireLicensePage: licence,
    };
  });
}
