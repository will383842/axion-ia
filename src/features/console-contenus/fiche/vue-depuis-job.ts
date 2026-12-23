// Fiche d'un contenu (lot L5) : construit, depuis la SORTIE d'un job « écrit, à relire », la même
// vue que celle d'un article publié (`BlogArticleView`), pour que le gabarit du site la rende.
// Module PUR (aucun accès base) : il reçoit la sortie brute et quelques champs du job.
//
// Sécurité : tout le HTML passe par la MÊME chaîne que `api/content-gen/preview/[jobId]/route.ts`
// (jetons de prix résolus, doublons de prix recollés, assainissement, documents internes retirés).
// Aucun texte n'atteint le gabarit sans être passé par `preparerHtml` ou `preparerTexte`.

import { collapsePriceProseDuplicates, resolvePriceTokens } from "@/content/pricing-tokens";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { buildToc } from "@/lib/knowledge/article-enrich";
import type { TocItem } from "@/components/seo/ArticleTOC";
import type { BlogArticleView } from "@/server/content-gen/blog/loader";
import { familleDe, type Famille } from "../famille";

/** Champs du job dont la vue a besoin (le reste vient de la sortie JSON). */
export interface JobPourVue {
  readonly id: string;
  readonly contentType: string;
  readonly anchorVilleSlug?: string | null;
  readonly createdAt?: Date | null;
}

export interface VueDepuisJob {
  readonly view: BlogArticleView;
  /** Corps assaini, ancres des H2 posées. Chaîne vide si le job n'a pas de corps. */
  readonly html: string;
  readonly tocItems: ReadonlyArray<TocItem>;
  readonly chapo: string | null;
  readonly tldr: string | null;
  readonly titre: string;
  readonly famille: Famille;
}

const texte = (v: unknown): string => (typeof v === "string" ? v : "");

/** Jetons de prix résolus + doublons recollés (texte brut, sans HTML). */
export function preparerTexte(brut: string): string {
  return sansDocumentsInternes(collapsePriceProseDuplicates(resolvePriceTokens(brut, "fr")));
}

/** Corps HTML : prix, assainissement, documents internes. Même ordre que la route d'aperçu. */
export function preparerHtml(brut: string): string {
  return sansDocumentsInternes(
    sanitizeContentGenHtml(collapsePriceProseDuplicates(resolvePriceTokens(brut, "fr"))),
  );
}

/** Corps déjà assaini → HTML avec ancres + sommaire. */
export function corpsAvecSommaire(htmlAssaini: string): {
  html: string;
  tocItems: ReadonlyArray<TocItem>;
} {
  if (!htmlAssaini) return { html: "", tocItems: [] };
  const r = buildToc(htmlAssaini);
  return {
    html: r.html,
    tocItems: r.toc.map((h) => ({ anchor: h.id, title: h.text, level: 2 as const })),
  };
}

function lireFaq(brut: unknown): Array<{ question: string; answer: string }> {
  if (!Array.isArray(brut)) return [];
  const sortie: Array<{ question: string; answer: string }> = [];
  for (const item of brut) {
    if (typeof item !== "object" || item === null) continue;
    const o = item as Record<string, unknown>;
    const question = preparerTexte(texte(o.question)).trim();
    const answer = preparerTexte(texte(o.answer)).trim();
    if (question && answer) sortie.push({ question, answer });
  }
  return sortie;
}

function lireImage(brut: unknown): {
  src: string | null;
  alt: string | null;
  nom: string | null;
  url: string | null;
} {
  const vide = { src: null, alt: null, nom: null, url: null };
  if (typeof brut !== "object" || brut === null) return vide;
  const o = brut as Record<string, unknown>;
  const src = texte(o.hotlinkUrl);
  // Seules les adresses https sont acceptées : jamais `javascript:` ni `data:`.
  if (!/^https:\/\//i.test(src)) return vide;
  const attr = (
    typeof o.attribution === "object" && o.attribution !== null ? o.attribution : {}
  ) as Record<string, unknown>;
  const url = texte(attr.photographerUrl);
  return {
    src,
    alt: texte(o.alt) || null,
    nom: texte(attr.photographer) || null,
    url: /^https:\/\//i.test(url) ? url : null,
  };
}

/** Tolère tout : sortie absente, champs manquants, types inattendus. */
export function vueDepuisJob(outputJsonRaw: unknown, job: JobPourVue): VueDepuisJob {
  const sortie =
    typeof outputJsonRaw === "object" && outputJsonRaw !== null && !Array.isArray(outputJsonRaw)
      ? (outputJsonRaw as Record<string, unknown>)
      : {};
  const titre = preparerTexte(texte(sortie.title)).trim() || "Sans titre";
  const metaDescription = preparerTexte(texte(sortie.metaDescription)).trim();
  const directAnswer = preparerTexte(texte(sortie.directAnswer)).trim();
  const pointCle = preparerTexte(texte(sortie.keyTakeaway)).trim();
  const metaTitre = preparerTexte(texte(sortie.metaTitle)).trim();
  const { html, tocItems } = corpsAvecSommaire(preparerHtml(texte(sortie.bodyHtml)));
  const isNews = job.contentType === "blog_from_rss" || sortie.isNews === true;
  const image = lireImage(sortie.heroImage);
  const minutes = typeof sortie.readingTimeMinutes === "number" ? sortie.readingTimeMinutes : null;
  const date = (job.createdAt ?? new Date(0)).toISOString();

  const eq = sortie.expertQuote;
  const expertQuote =
    typeof eq === "object" && eq !== null && texte((eq as Record<string, unknown>).text)
      ? {
          name: texte((eq as Record<string, unknown>).name),
          title: texte((eq as Record<string, unknown>).title) || null,
          text: preparerTexte(texte((eq as Record<string, unknown>).text)),
        }
      : null;

  const view: BlogArticleView = {
    slug: texte(sortie.slug) || `apercu-${job.id}`,
    title: titre,
    metaTitle: metaTitre || null,
    metaDescription: metaDescription || null,
    excerpt: metaDescription,
    body: html,
    publishedAt: date,
    updatedAt: null,
    readingTime: minutes ? `${minutes} min` : "",
    author: "Axion-IA.com",
    category: "",
    categorySlug: null,
    villeSlug: job.anchorVilleSlug ?? null,
    tags: [],
    tier: "tier-3-noindex-nofollow",
    source: "db",
    isNews,
    featuredImage: image.src,
    ogImage: null,
    ogImageWidth: null,
    ogImageHeight: null,
    featuredImageAlt: image.alt,
    featuredImageWidth: null,
    featuredImageHeight: null,
    directAnswer: directAnswer || null,
    photographerName: image.nom,
    photographerUrl: image.url,
    citations: [],
    faqItems: lireFaq(sortie.faq),
    keyTakeaway: pointCle || null,
    expertQuote,
    generatedByJobId: job.id,
    fsPost: null,
  };

  return {
    view,
    html,
    tocItems,
    chapo: metaDescription || null,
    tldr: directAnswer || null,
    titre,
    famille: familleDe({
      isNews,
      contentType: job.contentType,
      anchorVilleSlug: job.anchorVilleSlug ?? null,
    }),
  };
}
