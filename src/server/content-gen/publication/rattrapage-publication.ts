/**
 * Rattrapage des fiches « approuvées » qui n'ont jamais été publiées (suite de la PR 3619).
 *
 * Avant la PR 3619, une approbation dont l'envoi dans la file `content-publish` échouait laissait la fiche
 * `approved` à vie : le worker ne la voyait jamais. Ce module les retrouve et les remet en file.
 *
 * Module SANS « use server » (la Server Action est dans `actions/content-gen/rattrapage.ts`).
 *
 * Sûreté et idempotence :
 *  - une fiche est candidate seulement si elle est `approved`, non promue, sans article créé pour son job, avec un job
 *    encore en relecture / approuvé / en publication (jamais publié, échoué, annulé ou en quarantaine),
 *    et approuvée depuis plus de `DELAI_GRACE_MS` (une approbation en cours d'envoi n'est pas touchée) ;
 *  - les contenus d'actualité (RSS) de plus de 7 jours sont EXCLUS (mis de côté, jamais supprimés ni modifiés) ;
 *  - une fiche dont le job de publication est encore vivant dans Redis est comptée « déjà en file » ;
 *  - l'envoi réutilise `enqueuePublish` (jobId stable `publish-<id>`) et le worker est lui-même
 *    idempotent (article déjà créé = rien de plus) : deux clics ou deux administrateurs ne publient
 *    jamais deux fois ;
 *  - la première erreur Redis (`redis_delai`, `redis_absent`) arrête le lot ; le reste est compté en échec.
 */
import type { Prisma } from "../../../../prisma/generated/client";
import { refusDePublication } from "./adresse-finale";
import { derogationEnBase, MARQUEUR_DEROGATION, porteMarqueDerogation } from "./derogation-totale";
import { estEnQuarantaine, STATUTS_QUARANTAINE } from "./motifs-retenue";
import { CLE_RETOUCHE_CHARGEE_LE } from "./marqueur-retouche";
import {
  enqueuePublish,
  estErreurRedisIndisponible,
  publicationEnVol,
} from "./enfiler-publication";

/** Une approbation plus récente peut être en train d'être enfilée par l'action qui vient de la poser. */
export const DELAI_GRACE_MS = 15 * 60 * 1000;
/** Plafond par passage : le bouton se relance pour la suite (le compteur dit ce qui reste). */
export const PLAFOND_RATTRAPAGE = 200;

/** Contenus d'actualité (digest RSS) : au-delà de cet âge, ils ne sont plus rattrapés (jamais supprimés). */
export const AGE_MAX_ACTUALITE_JOURS = 7;
/** Types de contenu d'actualité soumis à la limite d'âge. */
export const TYPES_ACTUALITE = ["blog_from_rss"] as const;
export const RAISON_ACTUALITE_PERIMEE = `Actualité de plus de ${AGE_MAX_ACTUALITE_JOURS} jours : elle paraîtrait comme neuve. Laissée en l'état, ni supprimée ni modifiée.`;

function baseCondition(maintenant: Date): Prisma.ReviewQueueWhereInput {
  return {
    status: "approved",
    promotedToTier1At: null,
    reviewedAt: { lt: new Date(maintenant.getTime() - DELAI_GRACE_MS) },
  };
}

function actualitePerimee(maintenant: Date): Prisma.ContentGenJobWhereInput {
  return {
    contentType: { in: [...TYPES_ACTUALITE] },
    createdAt: { lt: new Date(maintenant.getTime() - AGE_MAX_ACTUALITE_JOURS * 86_400_000) },
  };
}

const STATUTS_JOB = ["needs_review", "approved", "publishing"] as const;

/**
 * Fiches PUBLIABLES : actualités de plus de 7 jours exclues. Un job en quarantaine n'est repris que
 * si la fiche porte la marque de « Publier quand même » (la trace est ensuite relue en base).
 */
export function conditionFichesARattraper(
  maintenant: Date = new Date(),
): Prisma.ReviewQueueWhereInput {
  const job = { outputBlogPostId: null, NOT: actualitePerimee(maintenant) };
  return {
    ...baseCondition(maintenant),
    OR: [
      { job: { ...job, status: { in: [...STATUTS_JOB] } } },
      {
        reviewNotes: { startsWith: MARQUEUR_DEROGATION },
        job: { ...job, status: { in: [...STATUTS_QUARANTAINE] } },
      },
    ],
  };
}

/** Fiches mises de côté : mêmes critères, mais actualité périmée. */
export function conditionFichesMisesDeCote(
  maintenant: Date = new Date(),
): Prisma.ReviewQueueWhereInput {
  return {
    ...baseCondition(maintenant),
    job: {
      status: { in: [...STATUTS_JOB] },
      outputBlogPostId: null,
      ...actualitePerimee(maintenant),
    },
  };
}

export interface FicheRattrapage {
  id: string;
  jobId: string;
  contentType: string;
  /** Date de génération du contenu (âge pris en compte pour les actualités). */
  createdAt: Date;
  titre: string | null;
  /** Date ISO du PREMIER chargement de retouche sur cette fiche (« retouchée le… »), sinon `null` : un rechargement garde la date. */
  retoucheLe: string | null;
}

export interface LigneBrute {
  id: string;
  jobId: string;
  reviewNotes?: string | null;
  job: {
    contentType: string;
    createdAt: Date;
    status?: string;
    inputPayload?: unknown;
    outputJsonRaw: unknown;
  };
}

export interface PortRattrapage {
  reviewQueue: {
    findMany(args: {
      where: Prisma.ReviewQueueWhereInput;
      select: {
        id: true;
        jobId: true;
        reviewNotes: true;
        job: {
          select: {
            contentType: true;
            createdAt: true;
            status: true;
            inputPayload: true;
            outputJsonRaw: true;
          };
        };
      };
      orderBy: { reviewedAt: "asc" };
      take: number;
    }): Promise<LigneBrute[]>;
    updateMany(args: {
      where: { id: string; status: "approved" };
      data: { status: "pending"; reviewNotes: string };
    }): Promise<{ count: number }>;
  };
  contentGenJob: {
    updateMany(args: {
      where: { id: string; status: { in: (typeof STATUTS_JOB)[number][] } };
      data: { status: "needs_review" };
    }): Promise<{ count: number }>;
  };
  article: {
    findMany(args: {
      where: { generatedByJobId: { in: string[] } };
      select: { generatedByJobId: true };
    }): Promise<Array<{ generatedByJobId: string | null }>>;
  };
}

/** Plafond de lecture du compteur : au-delà, l'écran affiche « N ou plus ». */
const PLAFOND_COMPTEUR = 2000;
/** Lignes détaillées affichées par tableau sur la page. */
export const PLAFOND_AFFICHAGE = 50;

function titreDe(raw: unknown): string | null {
  if (raw === null || typeof raw !== "object") return null;
  const t = (raw as Record<string, unknown>)["title"];
  return typeof t === "string" && t.trim().length > 0 ? t : null;
}

export function retoucheLeDe(raw: unknown): string | null {
  if (raw === null || typeof raw !== "object") return null;
  const d = (raw as Record<string, unknown>)[CLE_RETOUCHE_CHARGEE_LE];
  return typeof d === "string" && !Number.isNaN(Date.parse(d)) ? d : null;
}

async function listerBrut(
  db: PortRattrapage,
  where: Prisma.ReviewQueueWhereInput,
  take: number,
): Promise<LigneBrute[]> {
  const candidates = await db.reviewQueue.findMany({
    where,
    select: {
      id: true,
      jobId: true,
      reviewNotes: true,
      job: {
        select: {
          contentType: true,
          createdAt: true,
          status: true,
          inputPayload: true,
          outputJsonRaw: true,
        },
      },
    },
    orderBy: { reviewedAt: "asc" },
    take,
  });
  if (candidates.length === 0) return [];
  // Article.generatedByJobId n'a pas de relation Prisma : on exclut ici les jobs déjà publiés.
  const publies = await db.article.findMany({
    where: { generatedByJobId: { in: candidates.map((c) => c.jobId) } },
    select: { generatedByJobId: true },
  });
  const dejaPublies = new Set(publies.map((a) => a.generatedByJobId));
  return candidates.filter((c) => !dejaPublies.has(c.jobId));
}

async function lister(
  db: PortRattrapage,
  where: Prisma.ReviewQueueWhereInput,
  take: number,
): Promise<FicheRattrapage[]> {
  const lignes = await listerBrut(db, where, take);
  return lignes.map((c) => ({
    id: c.id,
    jobId: c.jobId,
    contentType: c.job.contentType,
    createdAt: c.job.createdAt,
    titre: titreDe(c.job.outputJsonRaw),
    retoucheLe: retoucheLeDe(c.job.outputJsonRaw),
  }));
}

export interface ContenuARattraper {
  id: string;
  titre: string | null;
  type: string;
  date: Date;
  texte: string;
}

function texteDe(raw: unknown): string {
  if (raw === null || typeof raw !== "object") return "";
  const b = (raw as Record<string, unknown>)["bodyHtml"];
  return typeof b === "string" ? b : "";
}

/** Mêmes fiches que `listerFichesARattraper` (même sélection), avec le texte du contenu. Lecture seule. */
export async function listerContenusARattraper(
  db: PortRattrapage,
  take: number,
  maintenant: Date = new Date(),
): Promise<ContenuARattraper[]> {
  const lignes = await listerBrut(db, conditionFichesARattraper(maintenant), take);
  return lignes.map((c) => ({
    id: c.id,
    titre: titreDe(c.job.outputJsonRaw),
    type: c.job.contentType,
    date: c.job.createdAt,
    texte: texteDe(c.job.outputJsonRaw),
  }));
}

/** Fiches publiables (article jamais créé, actualités périmées exclues), les plus anciennes d'abord. */
export function listerFichesARattraper(
  db: PortRattrapage,
  take: number,
  maintenant: Date = new Date(),
): Promise<FicheRattrapage[]> {
  return lister(db, conditionFichesARattraper(maintenant), take);
}

/** Fiches mises de côté (actualités de plus de 7 jours) : lecture seule. */
export function listerFichesMisesDeCote(
  db: PortRattrapage,
  take: number,
  maintenant: Date = new Date(),
): Promise<FicheRattrapage[]> {
  return lister(db, conditionFichesMisesDeCote(maintenant), take);
}

/** Compte seulement les publiables ; les mises de côté sont comptées à part. */
export async function compterFichesARattraper(
  db: PortRattrapage,
  maintenant: Date = new Date(),
): Promise<{ nombre: number; plafonne: boolean }> {
  const l = await listerFichesARattraper(db, PLAFOND_COMPTEUR, maintenant);
  return { nombre: l.length, plafonne: l.length >= PLAFOND_COMPTEUR };
}

export interface BilanRattrapage {
  /** Fiches remises dans la file de publication. */
  readonly enfilees: number;
  /** Fiches dont un job de publication était déjà vivant : rien touché. */
  readonly dejaEnFile: number;
  /** Fiches non traitées (erreur, ou Redis injoignable : le reste du lot n'est pas tenté). */
  readonly echecs: number;
  /** Premier message d'erreur rencontré, pour l'écran et le journal. */
  readonly premiereErreur: string | null;
  readonly arretRedis: boolean;
  /** Fiches au texte interdit : remises en attente avec le motif, jamais enfilées. */
  readonly refusees: number;
}

export interface DepsRattrapage {
  enfiler?: (id: string, derogationTotale?: boolean) => Promise<void>;
  /** Trace de « Publier quand même » relue en base. */
  derogation?: (id: string) => Promise<boolean>;
  enVol?: (id: string) => Promise<boolean>;
  signaler?: (e: unknown, id: string) => void;
}

async function derogationDeLaFiche(db: unknown, id: string): Promise<boolean> {
  const lecteur = db as { reviewQueue: { findUnique(a: unknown): PromiseLike<unknown> } };
  const fiche = (await lecteur.reviewQueue.findUnique({
    where: { id },
    select: {
      reviewedBy: true,
      reviewedAt: true,
      reviewNotes: true,
      job: { select: { outputJsonRaw: true } },
    },
  })) as {
    reviewedBy: string | null;
    reviewedAt: Date | null;
    reviewNotes: string | null;
    job: { outputJsonRaw: unknown } | null;
  } | null;
  if (!fiche) return false;
  return derogationEnBase(db, { id, ...fiche, sortie: fiche.job?.outputJsonRaw });
}

export async function rattraperPublications(
  db: PortRattrapage,
  deps: DepsRattrapage = {},
  maintenant: Date = new Date(),
): Promise<BilanRattrapage> {
  const enfiler =
    deps.enfiler ??
    ((id: string, derogee?: boolean) =>
      derogee ? enqueuePublish(id, true, true, true) : enqueuePublish(id, true));
  const derogation = deps.derogation ?? ((id: string) => derogationDeLaFiche(db, id));
  const enVol = deps.enVol ?? publicationEnVol;
  const fiches = await listerBrut(db, conditionFichesARattraper(maintenant), PLAFOND_RATTRAPAGE);
  let refusees = 0;
  let enfilees = 0;
  let dejaEnFile = 0;
  let echecs = 0;
  let premiereErreur: string | null = null;
  let arretRedis = false;
  for (let i = 0; i < fiches.length; i++) {
    const id = fiches[i]!.id;
    try {
      const { job, jobId, reviewNotes } = fiches[i]!;
      // « Publier quand même » : la dérogation, relue en base, suit la fiche remise en file.
      const derogee = porteMarqueDerogation(reviewNotes) && (await derogation(id));
      // Quarantaine sans trace de dérogation en base : rien n'est enfilé ni modifié.
      if (!derogee && estEnQuarantaine(fiches[i]!.job.status)) continue;
      const interdit = derogee
        ? null
        : refusDePublication({ ...job, id: jobId, inputPayload: job.inputPayload });
      if (interdit) {
        const remise = await db.reviewQueue.updateMany({
          where: { id, status: "approved" },
          data: {
            status: "pending",
            reviewNotes: [reviewNotes, interdit].filter(Boolean).join("\n"),
          },
        });
        // « À relire » exige le job en `needs_review` : sans cela la fiche resterait invisible.
        if (remise.count > 0) {
          await db.contentGenJob.updateMany({
            where: { id: jobId, status: { in: [...STATUTS_JOB] } },
            data: { status: "needs_review" },
          });
        }
        refusees++;
        continue;
      }
      if (await enVol(id)) {
        dejaEnFile++;
        continue;
      }
      if (derogee) await enfiler(id, true);
      else await enfiler(id);
      enfilees++;
    } catch (e) {
      echecs++;
      premiereErreur ??= e instanceof Error ? e.message : String(e);
      deps.signaler?.(e, id);
      if (estErreurRedisIndisponible(e)) {
        arretRedis = true;
        echecs += fiches.length - i - 1;
        break;
      }
    }
  }
  return { enfilees, dejaEnFile, echecs, premiereErreur, arretRedis, refusees };
}
