// Fiche d'un contenu (lot L5) : lecture seule en base. Trois cas selon la clé (`contrat.ts`) :
//   a-<id>  article publié          → vue du site (`loadBlogArticleForView`)
//   j-<id>  écrit, à relire         → vue construite depuis la sortie du job (`vueDepuisJob`)
//   s-<id>  sujet prévu, pas écrit  → sujet du plan (`PLAN_COMPLET`)
// Une panne de lecture REMONTE (error.tsx), elle ne devient jamais `null` : `null` veut dire « introuvable » (clé inconnue, article absent).

import { prisma } from "@/lib/prisma";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";
import { appliquerJoursDeplaces, sujetsLeJour } from "@/server/content-gen/plan-365/jours-deplaces";
import { lireJoursDeplacesBase } from "@/server/content-gen/plan-365/jours-deplaces-io";
import {
  cleIdempotencePlan365,
  PREFIXE_CLE_PLAN_365,
} from "@/server/content-gen/plan-365/plan-365";
import { lireParJourPlan365 } from "@/server/content-gen/plan-365/vue-console-io";
import type { SujetPlan365 } from "@/server/content-gen/plan-365/types";
import { chargerTypeContenu, loadBlogArticleForView } from "@/server/content-gen/blog/loader";
import type { BlogArticleView } from "@/server/content-gen/blog/loader";
import { resolveArticleRoute } from "@/server/content-gen/blog/resolve-article-route";
import { gabaritPourJob, type GabaritArticle } from "@/server/content-gen/blog/gabarits";
import { lireVersions } from "@/server/content-gen/correction/versions";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { chapoDeRepli } from "@/server/content-gen/shared/sources-et-chapo";
import type { TocItem } from "@/components/seo/ArticleTOC";
import { estARelire } from "../compteurs-donnees";
import { estEnQuarantaine } from "@/server/content-gen/publication/motifs-retenue";
import { campagneArretee, campagneFermee } from "@/server/content-gen/campaigns/campagne-arretee";
import { estJobEssaiClaude } from "@/server/content-gen/essai-claude";
import { estJobPorteur } from "@/server/content-gen/providers/job-porteur";
import { estArticleChaineTermine } from "@/server/content-gen/recovery/article-a-relire";
import { debutFenetreEchecsRecents } from "@/server/content-gen/shared/fenetre-echecs-recents";
import { familleDe, type Famille } from "../famille";
import type { CleFiche } from "../liens";
import { adresseFinale } from "@/server/content-gen/publication/adresse-finale";
import { lireBlocages } from "../relire/contexte-blocage";
import {
  notesLisibles,
  pointsEnDoute,
  separerNotes,
  type PointEnDoute,
} from "../relire/points-en-doute";
import type { TraductionActualite } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import { chargerActualitePubliee } from "@/app/[locale]/actualites/[slug]/charger";
import { loadGuideForView, type GuideArticleView } from "@/server/content-gen/guides/loader";
import { actualiteDepuisJob, guideDepuisJob, routeDuJob } from "./donnees-apercu";
import { corpsAvecSommaire, preparerHtml, preparerTexte } from "./vue-depuis-job";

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
  /** Données de la page publique quand ce contenu est servi par /actualites ou /guides. */
  readonly actualite?: TraductionActualite;
  readonly guide?: GuideArticleView;
}

export interface FichePubliee extends ApercuCommun {
  readonly genre: "a";
  /** Adresse publique de l'article (chemin du site, sans domaine). */
  readonly lienSite: string;
}

export interface FicheARelire extends ApercuCommun {
  readonly genre: "j";
  readonly jobId: string;
  /** Statut de la génération : dit pourquoi le contenu n'est pas à relire. */
  readonly statutJob?: string;
  /** Fiche de relecture, où se trouve « Corriger un passage » ; `null` s'il n'y en a pas. */
  readonly relectureId: string | null;
  /** Statut de la relecture (`pending`, `approved`…) ; `null` : pas de ligne de relecture. */
  readonly statutRelecture: string | null;
  /** Même règle que la liste et la pastille (`estARelire`) : faux si la relecture est déjà tranchée. */
  readonly aRelire: boolean;
  /** Job en échec ou mis de côté : où le relancer, si c'est possible. */
  readonly relance?: Relance | undefined;
  /** Job en quarantaine avec une fiche en attente : elle est dans « Bloqués ». */
  readonly quarantaine?: boolean;
  /** Empreinte du texte affiché, renvoyée telle quelle à `approveReview`. */
  readonly empreinte: string | null;
  /** Phrases en doute et leur motif, en français. */
  readonly points?: ReadonlyArray<PointEnDoute>;
  /** Notes de la fiche, sans étiquettes internes. */
  readonly notes?: string;
  /** Corrections déjà faites à la main. */
  readonly correctionsALaMain?: ReadonlyArray<string>;
  /** Textes d'avant les dernières modifications (avec leur rang dans la liste enregistrée). */
  readonly versions?: ReadonlyArray<VersionAffichee>;
  /** Demandes que la correction n'a pas pu faire. */
  readonly nonTraites?: ReadonlyArray<string>;
  /** Adresse sous laquelle l'article sera publié. */
  readonly adresse?: string | null;
  readonly historique?: Historique;
}

/** Mêmes refus que `retryJob`, et même liste que « En panne » (`filtreEchecsRecents`). */
export type Relance =
  | { readonly sorte: "en-panne" | "rythme" | "non" }
  | { readonly sorte: "campagne" | "campagne-en-pause"; readonly campagneId: string };

function ouRelancer(job: {
  readonly status: string;
  readonly idempotencyKey?: string | null;
  readonly contentType: string;
  readonly inputPayload: unknown;
  readonly outputJsonRaw: unknown;
  readonly createdAt: Date;
  readonly startedAt?: Date | null;
  readonly completedAt?: Date | null;
  readonly campaignId?: string | null;
  readonly campaign?: Parameters<typeof campagneArretee>[0] | null;
}): Relance | undefined {
  if (job.status !== "failed" && !estEnQuarantaine(job.status)) return undefined;
  const cle = job.idempotencyKey ?? "";
  if (cle.startsWith(PREFIXE_CLE_PLAN_365)) return { sorte: "rythme" };
  const ligne = { ...job, idempotencyKey: cle } as Parameters<typeof estJobPorteur>[0] &
    Parameters<typeof estJobEssaiClaude>[0];
  if (estJobPorteur(ligne) || estJobEssaiClaude(ligne) || job.contentType === "landing_ville") {
    return { sorte: "non" };
  }
  // Un article déjà rédigé par la chaîne revient en relecture, quelle que soit sa campagne.
  if (!estArticleChaineTermine(job.outputJsonRaw)) {
    if (campagneFermee(job.campaign)) return { sorte: "non" };
    if (job.campaign && job.campaignId && campagneArretee(job.campaign)) {
      return { sorte: "campagne-en-pause", campagneId: job.campaignId };
    }
  }
  const depuis = debutFenetreEchecsRecents(new Date());
  const recent = [job.completedAt, job.startedAt, job.createdAt].some((d) => !!d && d >= depuis);
  if (recent) return { sorte: "en-panne" };
  return job.campaignId ? { sorte: "campagne", campagneId: job.campaignId } : { sorte: "non" };
}

export interface VersionAffichee {
  readonly index: number;
  readonly enregistreeLe: string;
  readonly note: number | null;
  readonly titre: string;
  /** Début du texte, sans balises. */
  readonly extrait: string;
}

export interface Historique {
  readonly reviseLe: Date | null;
  readonly visibleGoogleLe: Date | null;
  readonly notes: string;
}

export interface FichePrevue {
  readonly genre: "s";
  /** Sujet du plan avec sa date EFFECTIVE (celle que lit le worker). */
  readonly sujet: SujetPlan365;
  readonly famille: Famille;
  /** Date d'origine du plan quand le sujet a été déplacé, sinon `null`. */
  readonly jourOrigine: string | null;
  /** Un job existe pour ce sujet (écrit, en cours, échoué ou annulé) : sa date ne se change plus. */
  readonly dejaEnfile: boolean;
  /** Sujets prévus le même jour (celui-ci compris, hors sujets déjà écrits). */
  readonly chargeDuJour: number;
  /** Cadence du plan : sujets écrits par jour. */
  readonly parJour: number;
}

/** Article retiré du site : pas d'aperçu (le chargeur public ne lit que le publié). */
export interface FicheRetiree {
  readonly genre: "r";
  readonly titre: string;
  readonly famille: Famille;
}

export type Fiche = FichePubliee | FicheRetiree | FicheARelire | FichePrevue;

export async function lireFiche(cle: CleFiche): Promise<Fiche | null> {
  if (cle.genre === "s") {
    const origine = PLAN_COMPLET.find((s) => s.id === cle.id);
    if (!origine) return null;
    // Date effective : celle que le worker applique (jours déplacés depuis la console, L8).
    const deplaces = await lireJoursDeplacesBase();
    const sujet = appliquerJoursDeplaces([origine], deplaces)[0] ?? origine;
    const memeJour = appliquerJoursDeplaces(PLAN_COMPLET, deplaces).filter(
      (s) => s.jourCible === sujet.jourCible,
    );
    const [job, jobsDuJour, parJour] = await Promise.all([
      prisma.contentGenJob.findFirst({
        where: { idempotencyKey: cleIdempotencePlan365(sujet.id) },
        select: { id: true },
      }),
      memeJour.length === 0
        ? Promise.resolve([])
        : prisma.contentGenJob.findMany({
            where: { idempotencyKey: { in: memeJour.map((s) => cleIdempotencePlan365(s.id)) } },
            select: { idempotencyKey: true },
          }),
      lireParJourPlan365(),
    ]);
    const enfiles = new Set(
      jobsDuJour.map((j) => j.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length)),
    );
    // Même règle que le calendrier (`familleDuSujet` de `calendrier-donnees.ts`, non exportée).
    return {
      genre: "s",
      sujet,
      famille: sujet.modele === "actualite" ? "actualite" : "guide",
      jourOrigine: sujet.jourCible === origine.jourCible ? null : origine.jourCible,
      dejaEnfile: job !== null,
      chargeDuJour: sujetsLeJour(memeJour, sujet.jourCible, enfiles),
      parJour,
    };
  }
  if (cle.genre === "a") return lireArticlePublie(cle.id);
  return lireJob(cle.id);
}

async function lireArticlePublie(id: string): Promise<FichePubliee | FicheRetiree | null> {
  const article = await prisma.article.findUnique({
    where: { id },
    select: {
      id: true,
      isNews: true,
      templateVariant: true,
      status: true,
      generatedByJobId: true,
      translations: { where: { locale: "fr" }, select: { slug: true, title: true }, take: 1 },
    },
  });
  const slug = article?.translations?.[0]?.slug;
  if (!article || !slug) return null;
  if (article.status === "archived") {
    return {
      genre: "r",
      titre: article.translations[0]?.title || "Sans titre",
      famille: familleDe({ isNews: article.isNews, contentType: null, anchorVilleSlug: null }),
    };
  }
  const view = await loadBlogArticleForView(slug, "fr");
  if (!view) return null;
  const { html, tocItems } = corpsAvecSommaire(preparerHtml(view.body));
  const type = await chargerTypeContenu(view);
  // Famille « ville » : `anchorVilleSlug` est sur le job qui a écrit l'article, pas sur l'article.
  const jobLie = article.generatedByJobId
    ? await prisma.contentGenJob.findUnique({
        where: { id: article.generatedByJobId },
        select: { contentType: true, anchorVilleSlug: true, inputPayload: true },
      })
    : null;
  const route = resolveArticleRoute({
    isNews: article.isNews,
    templateVariant: article.templateVariant,
    slug,
  });
  // Mêmes chargeurs que les pages publiques : vraie source, vraies dates, vraie image.
  const actualite = route === "actualites" ? await chargerActualitePubliee(slug) : null;
  const guide = route === "guides" ? await loadGuideForView(slug, "fr") : null;
  return {
    genre: "a",
    ...(actualite ? { actualite } : {}),
    ...(guide ? { guide } : {}),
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
    // Même choix que la page publique : le modèle du titre (inputPayload) d'abord, puis le type.
    gabarit: gabaritPourJob(
      { contentType: jobLie?.contentType ?? type, inputPayload: jobLie?.inputPayload },
      html,
      view.title,
    ),
    lienSite: `/fr/${route}/${slug}`,
  };
}

/** Texte brut du début d'un HTML : jamais rendu comme HTML. */
function texteCourt(html: unknown, max = 1200): string {
  if (typeof html !== "string") return "";
  const brut = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return brut.length > max ? `${brut.slice(0, max)}…` : brut;
}

function pointsNonTraites(sortie: unknown): string[] {
  const c = (sortie as { correctionHumaine?: { pointsNonTraites?: unknown } } | null)
    ?.correctionHumaine;
  const p = c?.pointsNonTraites;
  return Array.isArray(p) ? p.filter((x): x is string => typeof x === "string").slice(0, 20) : [];
}

async function lireJob(jobId: string): Promise<FicheARelire | null> {
  const job = await prisma.contentGenJob.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      status: true,
      contentType: true,
      anchorVilleSlug: true,
      inputPayload: true,
      templateId: true,
      createdAt: true,
      startedAt: true,
      completedAt: true,
      idempotencyKey: true,
      campaignId: true,
      campaign: { select: { status: true, archivedAt: true } },
      outputJsonRaw: true,
      errorMessage: true,
      outputBlogPostId: true,
      reviewQueue: {
        select: {
          id: true,
          status: true,
          reviewNotes: true,
          reviewedAt: true,
          promotedToTier1At: true,
        },
      },
    },
  });
  if (!job) return null;
  const donnees = routeDuJob(job);
  const { vue, route } = donnees;
  const aRelire = estARelire({
    jobStatus: job.status,
    reviewStatus: job.reviewQueue?.status ?? null,
  });
  const { note, historique } = separerNotes(job.reviewQueue?.reviewNotes);
  const blocages = aRelire && job.reviewQueue ? await lireBlocages(job.reviewQueue.id) : {};
  return {
    genre: "j",
    ...(route === "actualites" ? { actualite: actualiteDepuisJob(job, donnees) } : {}),
    ...(route === "guides" ? { guide: guideDepuisJob(job, donnees) } : {}),
    jobId: job.id,
    statutJob: job.status,
    relectureId: job.reviewQueue?.id ?? null,
    titre: vue.titre,
    famille: vue.famille,
    view: vue.view,
    html: vue.html || null,
    tocItems: vue.tocItems,
    chapo: vue.chapo,
    tldr: vue.tldr,
    gabarit: gabaritPourJob(job, vue.html, vue.titre),
    statutRelecture: job.reviewQueue?.status ?? null,
    aRelire,
    quarantaine: estEnQuarantaine(job.status) && job.reviewQueue?.status === "pending",
    relance: ouRelancer(job),
    empreinte: empreinteSortie(job.outputJsonRaw),
    points: pointsEnDoute(job.contentType, job.outputJsonRaw, adresseFinale(job), blocages),
    notes: notesLisibles(note),
    correctionsALaMain: historique,
    versions: lireVersions(job.outputJsonRaw).map((v, index) => ({
      index,
      enregistreeLe: v.enregistreeLe,
      note: v.qualityScore ?? null,
      titre: typeof v.sortie["title"] === "string" ? v.sortie["title"] : "",
      extrait: texteCourt(v.sortie["bodyHtml"]),
    })),
    nonTraites: pointsNonTraites(job.outputJsonRaw),
    adresse: adresseFinale(job),
    historique: {
      reviseLe: job.reviewQueue?.reviewedAt ?? null,
      visibleGoogleLe: job.reviewQueue?.promotedToTier1At ?? null,
      // Notes entières (les corrections à la main y sont tracées avec leur auteur).
      notes: job.reviewQueue?.reviewNotes ?? "",
    },
  };
}
