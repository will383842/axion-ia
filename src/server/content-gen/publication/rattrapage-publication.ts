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
 *  - une fiche dont le job de publication est encore vivant dans Redis est comptée « déjà en file » ;
 *  - l'envoi réutilise `enqueuePublish` (jobId stable `publish-<id>`) et le worker est lui-même
 *    idempotent (article déjà créé = rien de plus) : deux clics ou deux administrateurs ne publient
 *    jamais deux fois ;
 *  - la première erreur Redis (`redis_delai`, `redis_absent`) arrête le lot ; le reste est compté en échec.
 */
import type { Prisma } from "../../../../prisma/generated/client";
import {
  enqueuePublish,
  estErreurRedisIndisponible,
  publicationEnVol,
} from "./enfiler-publication";

/** Une approbation plus récente peut être en train d'être enfilée par l'action qui vient de la poser. */
export const DELAI_GRACE_MS = 15 * 60 * 1000;
/** Plafond par passage : le bouton se relance pour la suite (le compteur dit ce qui reste). */
export const PLAFOND_RATTRAPAGE = 200;

export function conditionFichesARattraper(
  maintenant: Date = new Date(),
): Prisma.ReviewQueueWhereInput {
  return {
    status: "approved",
    promotedToTier1At: null,
    reviewedAt: { lt: new Date(maintenant.getTime() - DELAI_GRACE_MS) },
    job: {
      status: { in: ["needs_review", "approved", "publishing"] },
      outputBlogPostId: null,
    },
  };
}

export interface PortRattrapage {
  reviewQueue: {
    findMany(args: {
      where: Prisma.ReviewQueueWhereInput;
      select: { id: true; jobId: true };
      orderBy: { reviewedAt: "asc" };
      take: number;
    }): Promise<Array<{ id: string; jobId: string }>>;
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

/** Fiches approuvées sans publication (article jamais créé), les plus anciennes d'abord. */
export async function listerFichesARattraper(
  db: PortRattrapage,
  take: number,
  maintenant: Date = new Date(),
): Promise<Array<{ id: string; jobId: string }>> {
  const candidates = await db.reviewQueue.findMany({
    where: conditionFichesARattraper(maintenant),
    select: { id: true, jobId: true },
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
}

export interface DepsRattrapage {
  enfiler?: (id: string) => Promise<void>;
  enVol?: (id: string) => Promise<boolean>;
  signaler?: (e: unknown, id: string) => void;
}

export async function rattraperPublications(
  db: PortRattrapage,
  deps: DepsRattrapage = {},
  maintenant: Date = new Date(),
): Promise<BilanRattrapage> {
  const enfiler = deps.enfiler ?? ((id: string) => enqueuePublish(id, true));
  const enVol = deps.enVol ?? publicationEnVol;
  const fiches = await listerFichesARattraper(db, PLAFOND_RATTRAPAGE, maintenant);
  let enfilees = 0;
  let dejaEnFile = 0;
  let echecs = 0;
  let premiereErreur: string | null = null;
  let arretRedis = false;
  for (let i = 0; i < fiches.length; i++) {
    const id = fiches[i]!.id;
    try {
      if (await enVol(id)) {
        dejaEnFile++;
        continue;
      }
      await enfiler(id);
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
  return { enfilees, dejaEnFile, echecs, premiereErreur, arretRedis };
}
