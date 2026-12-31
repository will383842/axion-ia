// Données des gabarits publics construites depuis un job « à relire » : une seule construction pour la
// fiche de la console et pour l'aperçu de relecture (`RenduApercu`). Une donnée absente reste absente
// (le contenu n'est pas publié : ni date de publication, ni date de mise à jour).
//
// Sécurité : tout le texte passe par `vueDepuisJob` / `preparerHtml` / `preparerTexte` avant d'atteindre
// un gabarit ; les adresses externes sont limitées à http(s).

import type { ContentType } from "../../../../prisma/generated/client";
import type { TraductionActualite } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import {
  resolveArticleRoute,
  type ArticleRouteSegment,
} from "@/server/content-gen/blog/resolve-article-route";
import { parseStepsFromBody, type GuideArticleView } from "@/server/content-gen/guides/loader";
import { adresseFinale } from "@/server/content-gen/publication/adresse-finale";
import { preparerHtml, preparerTexte, vueDepuisJob, type VueDepuisJob } from "./vue-depuis-job";

export interface JobApercu {
  readonly id: string;
  readonly contentType: ContentType;
  readonly anchorVilleSlug: string | null;
  readonly inputPayload: unknown;
  readonly templateId: string | null;
  readonly createdAt: Date;
  readonly outputJsonRaw: unknown;
}

/** Aucun article n'a cet identifiant : la lecture des citations (colonne UUID) ne rend rien. */
const ARTICLE_ABSENT = "00000000-0000-0000-0000-000000000000";

const texte = (v: unknown): string => (typeof v === "string" ? v : "");
const objet = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const adresseWeb = (v: unknown): string | null =>
  /^https?:\/\//i.test(texte(v)) ? texte(v) : null;

export interface RouteJob {
  readonly route: ArticleRouteSegment;
  readonly slug: string;
  readonly vue: VueDepuisJob;
}

/** Page publique qui servira ce job : même règle que le site (`resolveArticleRoute`). */
export function routeDuJob(job: JobApercu): RouteJob {
  const vue = vueDepuisJob(job.outputJsonRaw, job);
  const slug = adresseFinale(job) ?? vue.view.slug;
  const route = resolveArticleRoute({
    isNews: vue.view.isNews,
    templateVariant: job.templateId,
    slug,
  });
  return { route, slug, vue };
}

export function actualiteDepuisJob(job: JobApercu, { slug, vue }: RouteJob): TraductionActualite {
  const { view } = vue;
  const sortie = objet(job.outputJsonRaw);
  const entree = objet(job.inputPayload);
  // Seuls les champs lus par le gabarit sont fournis : la ligne n'existe pas encore en base.
  return {
    title: view.title,
    slug,
    body: preparerHtml(texte(sortie.bodyHtml)),
    bodyText: preparerTexte(texte(sortie.bodyText)) || null,
    excerpt: view.excerpt || null,
    metaDescription: view.metaDescription,
    ogImage: null,
    updatedAt: null,
    article: {
      id: ARTICLE_ABSENT,
      publishedAt: null,
      createdAt: job.createdAt,
      featuredImage: view.featuredImage,
      featuredImageAltFr: view.featuredImageAlt,
      featuredImagePhotographerName: view.photographerName,
      featuredImagePhotographerUrl: view.photographerUrl,
      newsSourceUrl: adresseWeb(entree.rssLink),
      newsSourceName: texte(entree.rssSourceName) || null,
      newsCategory: null,
      publishedAtDateline: null,
      keyTakeaway: view.keyTakeaway,
      expertQuoteName: view.expertQuote?.name ?? null,
      expertQuoteTitle: view.expertQuote?.title ?? null,
      expertQuoteText: view.expertQuote?.text ?? null,
      faqJson: view.faqItems,
      indexationTier: "tier_3_noindex_nofollow",
      category: null,
    },
  } as unknown as TraductionActualite;
}

export function guideDepuisJob(job: JobApercu, { slug, vue }: RouteJob): GuideArticleView {
  const { view } = vue;
  const corps = preparerHtml(texte(objet(job.outputJsonRaw).bodyHtml));
  const etapes = parseStepsFromBody(corps);
  const mots = corps
    .replace(/<[^>]*>/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return {
    slug,
    title: view.title,
    excerpt: view.metaDescription ?? "",
    body: corps,
    // Exigées par le type ; jamais affichées (`sansDates`).
    publishedAt: job.createdAt,
    updatedAt: job.createdAt,
    tier: "tier_3_noindex_nofollow",
    steps: etapes,
    hasStructuredSteps: etapes.length >= 2,
    readingTimeMinutes: Math.max(1, Math.round(mots / 220)),
    faqItems: view.faqItems ?? [],
    citations: [],
    featuredImage: view.featuredImage,
    featuredImageAlt: view.featuredImageAlt,
    photographerName: view.photographerName,
    photographerUrl: view.photographerUrl,
    keyTakeaway: view.keyTakeaway ?? null,
    expertQuote: view.expertQuote ?? null,
  };
}
