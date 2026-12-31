/**
 * Garde de plafond par job (équipe éditoriale, PR 12).
 *
 * Le worker inscrit, pour un `jobId`, une fonction qui lève quand le plafond de coût du job
 * est atteint. Le routeur de fournisseurs l'attend AVANT chaque appel payant : ainsi les
 * appels internes du générateur et l'appel court de réparation de la réponse directe sont
 * couverts, sans modifier chaque générateur. Aucun job inscrit (équipe éteinte) = aucun effet.
 */

import { Prisma, type ProviderKey } from "../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { JobAnnuleError, signalDuJob } from "@/server/queue/lib/signal-job";
import { ProviderError } from "./IProvider";

type Garde = () => Promise<unknown>;

const gardes = new Map<string, Garde>();

/** Inscrit la garde d'un job ; rend la fonction qui la retire (à appeler dans un `finally`). */
export function inscrirePlafondJob(jobId: string, garde: Garde): () => void {
  gardes.set(jobId, garde);
  return () => {
    if (gardes.get(jobId) === garde) gardes.delete(jobId);
  };
}

/** Attend la garde du job, s'il y en a une. Lève ce que la garde lève (plafond, lecture en échec). */
export async function verifierPlafondJob(jobId: string | undefined): Promise<void> {
  if (!jobId) return;
  // Avant la garde : après une relance, la garde inscrite sous cette clé est celle de la relance.
  if (signalDuJob(jobId)?.aborted) throw new JobAnnuleError(jobId);
  const garde = gardes.get(jobId);
  if (garde) await garde();
}

/** Modèle des lignes de réservation du registre des coûts (jamais un vrai modèle). */
export const MODELE_RESERVATION_JOB = "reservation-plafond-job";

/** Estimation prudente d'UN appel payant, réservée avant l'appel (dollars). */
export const ESTIMATION_APPEL_JOB_USD: Readonly<Record<string, number>> = {
  openai: 0.5,
  perplexity: 0.1,
};

type LectureJob = { plafond: string | null; total: number | string | null };

function refus(message: string, provider: ProviderKey): ProviderError {
  return new ProviderError(message, "cost_cap_reached", provider, false);
}

/**
 * Plafond lu sur le job : `null` = le job n'en porte pas ; un plafond illisible REFUSE (jamais
 * « pas de limite »). `total` = cumul du registre des coûts du job (réservations comprises).
 */
function lirePlafond(
  lignes: ReadonlyArray<LectureJob>,
  provider: ProviderKey,
): { plafond: number; total: number } | null {
  const brut = lignes[0]?.plafond;
  if (brut === undefined || brut === null) return null;
  const plafond = Number(brut);
  if (!(Number.isFinite(plafond) && plafond > 0)) {
    throw refus("Plafond de coût du job illisible : appel refusé", provider);
  }
  const total = Number(lignes[0]?.total ?? 0);
  if (!Number.isFinite(total))
    throw refus("Cumul de coût du job illisible : appel refusé", provider);
  return { plafond, total };
}

const REQUETE_JOB = (jobId: string) =>
  Prisma.sql`SELECT j."inputPayload"->>'plafondJobUsd' AS plafond,
      (SELECT COALESCE(SUM("costUsd"), 0)::float8 FROM cost_ledger WHERE "jobId" = j.id) AS total
      FROM content_gen_jobs j WHERE j.id = ${jobId}`;

/**
 * Anthropic : un job qui porte un plafond (`inputPayload.plafondJobUsd`, jobs de campagne : 3 $)
 * DOIT arriver avec une réservation atomique (`req.reservationId`, posée par `reserverCout`).
 * Sans elle, l'appel est refusé AVANT toute dépense : une simple lecture du cumul ne protège pas
 * deux appels simultanés. Job sans plafond, ou sans `jobId` : aucun effet.
 */
export async function exigerReservationSiPlafonne(
  jobId: string | undefined,
  reservationId: string | undefined,
  provider: ProviderKey,
): Promise<void> {
  if (!jobId || reservationId) return;
  const lu = lirePlafond(await prisma.$queryRaw<LectureJob[]>(REQUETE_JOB(jobId)), provider);
  if (lu === null) return;
  throw refus(
    `Le job porte un plafond de coût (${lu.plafond} $) : sans réservation atomique, l'appel est refusé avant dépense`,
    provider,
  );
}

/**
 * OpenAI et Perplexity : réservation atomique par job, sur le modèle de `reserverCout`
 * (`blog-claude-ledger.ts`). Sous un verrou consultatif PAR JOB, on lit le plafond et le cumul, on
 * refuse si cumul + estimation DÉPASSE le plafond, sinon on pose une ligne de réservation dans le
 * registre des coûts ; elle est retirée après l'appel (le coût réel a alors été inscrit par le
 * fournisseur). Deux appels simultanés du même job se voient donc l'un l'autre. Job sans plafond,
 * ou sans `jobId` : l'appel passe tel quel.
 */
export async function avecReservationJob<T>(
  jobId: string | undefined,
  provider: ProviderKey,
  estimeUsd: number,
  appel: () => Promise<T>,
): Promise<T> {
  if (!jobId) return appel();
  const reservationId = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plafond-job:${jobId}`}))`;
      const lu = lirePlafond(await tx.$queryRaw<LectureJob[]>(REQUETE_JOB(jobId)), provider);
      if (lu === null) return null;
      if (lu.total + estimeUsd > lu.plafond) {
        throw refus(
          `Plafond de coût du job atteint (${lu.plafond} $) : appel refusé avant dépense`,
          provider,
        );
      }
      const ligne = await tx.costLedger.create({
        data: {
          jobId,
          provider,
          model: MODELE_RESERVATION_JOB,
          tokensInput: 0,
          tokensOutput: 0,
          costUsd: estimeUsd,
          role: "reservation",
        },
        select: { id: true },
      });
      return ligne.id;
    },
    { timeout: 10_000, maxWait: 5_000 },
  );
  try {
    return await appel();
  } finally {
    if (reservationId !== null) {
      // Neutralisée, jamais supprimée (cliquet des suppressions) : la ligne reste, à 0 $, le coût
      // réel ayant été inscrit par le fournisseur.
      await prisma.costLedger
        .update({ where: { id: reservationId }, data: { costUsd: 0 } })
        .catch((e: unknown) => {
          // Une réservation restée compte en trop (prudent) : elle est signalée, jamais ignorée.
          console.error(`[plafond-job] réservation ${reservationId} non neutralisée`, e);
        });
    }
  }
}
