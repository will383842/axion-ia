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
  const garde = gardes.get(jobId);
  if (garde) await garde();
}

/**
 * Plafond de coût PAR JOB (`inputPayload.plafondJobUsd`, posé sur les jobs de campagne : 3 $).
 * À appeler AVANT tout appel payant, quel que soit le fournisseur et qu'il y ait ou non une
 * réservation : un job qui porte un plafond ne dépense jamais au-delà. Le cumul est celui du
 * registre des coûts (réservations comprises, donc prudent). Sans `jobId` ou sans plafond sur le
 * job : aucun effet. Un plafond illisible refuse (jamais « pas de limite »).
 */
export async function verifierPlafondCoutJob(
  jobId: string | undefined,
  provider: ProviderKey,
): Promise<void> {
  if (!jobId) return;
  const lignes = await prisma.$queryRaw<
    Array<{ plafond: string | null; total: number | string | null }>
  >(
    Prisma.sql`SELECT j."inputPayload"->>'plafondJobUsd' AS plafond,
      (SELECT COALESCE(SUM("costUsd"), 0)::float8 FROM cost_ledger WHERE "jobId" = j.id) AS total
      FROM content_gen_jobs j WHERE j.id = ${jobId}`,
  );
  const brut = lignes[0]?.plafond;
  if (brut === undefined || brut === null) return;
  const plafond = Number(brut);
  if (!(Number.isFinite(plafond) && plafond > 0)) {
    throw new ProviderError(
      "Plafond de coût du job illisible : appel refusé",
      "cost_cap_reached",
      provider,
      false,
    );
  }
  const total = Number(lignes[0]?.total ?? 0);
  if (!Number.isFinite(total) || total >= plafond) {
    throw new ProviderError(
      `Plafond de coût du job atteint (${plafond} $) : appel refusé avant dépense`,
      "cost_cap_reached",
      provider,
      false,
    );
  }
}
