/**
 * Content Generator — Notation qualité centralisée (round 3 2026-06-18).
 *
 * Les ~10 générateurs dupliquaient le MÊME bloc de notation avec des valeurs
 * codées en dur qui sous-notaient TOUS les types :
 *   - contentKind: "article" (faux pour faq/guide/landing/comparison)
 *   - hasPersonManonJsonLd: false (or le rendu l'ajoute toujours)
 *   - h1/canonical/image non crédités (fournis par la PAGE, pas le body)
 *   - qualityScore = moyenne(seo, Flesch BRUT) (pénalise la densité B2B)
 *
 * Deux helpers SOURCE-UNIQUE, insérables sans casser le reste du générateur
 * (qui garde ses objets seo/readability pour le feedback/logging) :
 *   - articlePageSeoDefaults : à spreader dans l'appel computeSeoScore.
 *   - qualityFromScores       : la formule (lisibilité en bande B2B + doctrine).
 */
import { readabilityFitScore } from "./readability";
import type { SeoScoreInput } from "./seo-score";
import { seoContentKind } from "../generators/seo-content-kind";

/**
 * Champs SEO « page-level » du rendu, MESURÉS et non plus accordés d'office :
 *  - contentKind dérivé du type (cible de longueur correcte) ;
 *  - canonical : posée seulement si le slug est valide (kebab-case non vide), car
 *    generateMetadata ne peut pas produire une URL exacte avec un slug vide ou
 *    mal formé ;
 *  - hasPageH1 : le body n'a pas de <h1> par design (sanitizer), la page rend le
 *    titre en <h1> ; le scorer vérifie que le titre n'est pas vide ;
 *  - image : AUCUNE image n'existe au moment de la notation (le héros est
 *    assigné au publish) : 0 compté, sauf si l'appelant mesure `images` ;
 *  - Person/auteur JSON-LD : l'auteur est émis par le gabarit de page
 *    (`auteurArticleJsonLd`), constante de rendu, créditée.
 */
export function articlePageSeoDefaults(
  slug: string,
  contentTypeSlug: string,
  images: { count: number; withAlt: number } = { count: 0, withAlt: 0 },
): Pick<
  SeoScoreInput,
  | "contentKind"
  | "hasPersonManonJsonLd"
  | "hasPageH1"
  | "canonical"
  | "imageCount"
  | "imagesWithAlt"
> {
  const slugValide = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  return {
    contentKind: seoContentKind(contentTypeSlug),
    hasPersonManonJsonLd: true,
    hasPageH1: true,
    ...(slugValide ? { canonical: `https://axion-ia.com/fr/blog/${slug}` } : {}),
    imageCount: images.count,
    imagesWithAlt: images.withAlt,
  };
}

/**
 * Net de sécurité titres (audit blog 2026-07-03) : borne un titre/metaTitle à
 * `max` caractères (défaut 60 — au-delà Google tronque en SERP), en coupant sur
 * une limite de mot et en retirant une ponctuation de séparation traînante
 * (« : », « — », « ,… »). Ne touche PAS à la casse : les noms propres FR
 * (« Aix-en-Provence », « Saint-Étienne ») doivent garder leurs majuscules ; la
 * sentence case et l'absence d'année en dur sont pilotées par le prompt PLAN.
 * SOURCE UNIQUE, à appeler après le parse du plan dans chaque générateur.
 */
export function clampTitle(title: string, max = 60): string {
  const t = (title ?? "").trim();
  if (t.length <= max) return t;
  let cut = t.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > max * 0.5) cut = cut.slice(0, lastSpace);
  return cut.replace(/[\s:—–,;.-]+$/u, "").trim();
}

/**
 * qualityScore = moyenne(SEO, lisibilité FITNESS). La lisibilité Flesch brute
 * pénalisait le contenu IA B2B (dense par nature) ; readabilityFitScore crédite
 * pleinement une densité professionnelle (cf. readability.ts). -30 si la
 * doctrine échoue. SOURCE UNIQUE de la formule pour tous les générateurs.
 */
export function qualityFromScores(
  seoScore: number,
  readabilityRawScore: number,
  doctrinePassed: boolean,
): number {
  const base = Math.round((seoScore + readabilityFitScore(readabilityRawScore)) / 2);
  return doctrinePassed ? base : Math.max(0, base - 30);
}

/**
 * Append une section « Sources » HTML avec les liens d'autorité sélectionnés
 * (INSEE/DARES/BPI/EU AI Act…). CORRECTIF CITATIONS round 4 2026-06-18 : le LLM
 * n'intégrait JAMAIS les liens externes fournis dans le prompt → citationCount=0
 * sur TOUS les articles (−6 pts SEO). On les pose donc déterministe, en fin de
 * body : vraies sources d'autorité (bon pour l'EEAT) + citationCount garanti.
 * Idempotent (no-op si déjà une section Sources ou si aucun lien).
 */
export function appendSourcesSection(
  bodyHtml: string,
  links: ReadonlyArray<{ url: string; title: string }>,
): string {
  if (!links || links.length === 0) return bodyHtml;
  if (/id="sources-axion"/.test(bodyHtml)) return bodyHtml; // déjà injecté
  const items = links
    .slice(0, 6)
    .map(
      (l) => `<li><a href="${l.url}" target="_blank" rel="noopener noreferrer">${l.title}</a></li>`,
    )
    .join("");
  return `${bodyHtml}\n<section id="sources-axion"><h2>Sources</h2><ul>${items}</ul></section>`;
}
