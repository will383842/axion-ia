// Fiche d'un contenu (lot L5) : lecture seule en base. Trois cas selon la clé (`contrat.ts`) :
//   a-<id>  article publié          → vue du site (`loadBlogArticleForView`)
//   j-<id>  écrit, à relire         → vue construite depuis la sortie du job (`vueDepuisJob`)
//   s-<id>  sujet prévu, pas écrit  → sujet du plan (`PLAN_COMPLET`)
// Une panne de lecture REMONTE (error.tsx), elle ne devient jamais `null` : `null` veut dire « introuvable » (clé inconnue, article absent).

import { prisma } from "@/lib/prisma";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";
import type { SujetPlan365 } from "@/server/content-gen/plan-365/types";
import { chargerTypeContenu, loadBlogArticleForView } from "@/server/content-gen/blog/loader";
import type { BlogArticleView } from "@/server/content-gen/blog/loader";
import { resolveArticleRoute } from "@/server/content-gen/blog/resolve-article-route";
import { gabaritPourType, type GabaritArticle } from "@/server/content-gen/blog/gabarits";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { chapoDeRepli } from "@/server/content-gen/shared/sources-et-chapo";
import type { TocItem } from "@/components/seo/ArticleTOC";
import { familleDe, type Famille } from "../famille";
import type { CleFiche } from "../liens";
import { corpsAvecSommaire, preparerHtml, preparerTexte, vueDepuisJob } from "./vue-depuis-job";

interface ApercuCommun {
  readonly titre: string;
  readonly famille: Famille;
  readonly view: BlogArticleView;
  /** Corps prêt à rendre (assaini, ancres posées) ; `null` si vide. */
  readonly html: string | null;
  readonly tocItems: ReadonlyArray<TocItem>;
  readonly chapo: string | null;
  readonly tldr: string | null;
  readonly gabarit: GabaritArticle;
}

export interface FichePubliee extends ApercuCommun {
  readonly genre: "a";
  /** Adresse publique de l'article (chemin du site, sans domaine). */
  readonly lienSite: string;
}

export interface FicheARelire extends ApercuCommun {
  readonly genre: "j";
  readonly jobId: string;
  /** Statut de la relecture (`pending`, `approved`…) ; `null` : pas de ligne de relecture. */
  readonly statutRelecture: string | null;
  /** Empreinte du texte affiché, renvoyée telle quelle à `approveReview`. */
  readonly empreinte: string | null;
}

export interface FichePrevue {
  readonly genre: "s";
  readonly sujet: SujetPlan365;
  readonly famille: Famille;
}

export type Fiche = FichePubliee | FicheARelire | FichePrevue;

export async function lireFiche(cle: CleFiche): Promise<Fiche | null> {
  if (cle.genre === "s") {
    const sujet = PLAN_COMPLET.find((s) => s.id === cle.id);
    if (!sujet) return null;
    // Même règle que le calendrier : actualité si le modèle l'est, sinon guide (le plan ne porte pas de ville).
    return { genre: "s", sujet, famille: sujet.modele === "actualite" ? "actualite" : "guide" };
  }
  if (cle.genre === "a") return lireArticlePublie(cle.id);
  return lireJob(cle.id);
}

async function lireArticlePublie(id: string): Promise<FichePubliee | null> {
  const article = await prisma.article.findUnique({
    where: { id },
    select: {
      id: true,
      isNews: true,
      templateVariant: true,
      status: true,
      generatedByJobId: true,
      translations: { where: { locale: "fr" }, select: { slug: true }, take: 1 },
    },
  });
  const slug = article?.translations?.[0]?.slug;
  if (!article || !slug) return null;
  const view = await loadBlogArticleForView(slug, "fr");
  if (!view) return null;
  const { html, tocItems } = corpsAvecSommaire(preparerHtml(view.body));
  const type = await chargerTypeContenu(view);
  // Famille « ville » : `anchorVilleSlug` est sur le job qui a écrit l'article, pas sur l'article.
  const jobLie = article.generatedByJobId
    ? await prisma.contentGenJob.findUnique({
        where: { id: article.generatedByJobId },
        select: { contentType: true, anchorVilleSlug: true },
      })
    : null;
  const route = resolveArticleRoute({
    isNews: article.isNews,
    templateVariant: article.templateVariant,
    slug,
  });
  return {
    genre: "a",
    titre: view.title,
    famille: familleDe({
      isNews: article.isNews,
      contentType: jobLie?.contentType ?? type,
      anchorVilleSlug: jobLie?.anchorVilleSlug ?? null,
    }),
    view,
    html: html || null,
    tocItems,
    chapo: chapoDeRepli(view.excerpt, view.metaDescription) || null,
    tldr: view.directAnswer ? preparerTexte(view.directAnswer) : null,
    gabarit: gabaritPourType(type, html),
    lienSite: `/fr/${route}/${slug}`,
  };
}

async function lireJob(jobId: string): Promise<FicheARelire | null> {
  const job = await prisma.contentGenJob.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      contentType: true,
      anchorVilleSlug: true,
      createdAt: true,
      outputJsonRaw: true,
      reviewQueue: { select: { id: true, status: true } },
    },
  });
  if (!job) return null;
  const vue = vueDepuisJob(job.outputJsonRaw, job);
  return {
    genre: "j",
    jobId: job.id,
    titre: vue.titre,
    famille: vue.famille,
    view: vue.view,
    html: vue.html || null,
    tocItems: vue.tocItems,
    chapo: vue.chapo,
    tldr: vue.tldr,
    gabarit: gabaritPourType(job.contentType, vue.html),
    statutRelecture: job.reviewQueue?.status ?? null,
    empreinte: empreinteSortie(job.outputJsonRaw),
  };
}
