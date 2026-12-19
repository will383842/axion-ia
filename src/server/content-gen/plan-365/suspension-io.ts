/**
 * Plan 365 — retour arrière : suspendre les jobs EN FILE du plan (clé de job `plan365:v1:`).
 *
 * Ne touche JAMAIS un job hors plan (filtre sur le préfixe de clé), ni un job déjà en cours
 * (statut autre que `queued`, donc rien de payé n'est interrompu). Réversible : un job suspendu
 * apparaît « bloqué » dans la console, et « Remettre en jeu » le reprend. Aucune migration.
 */

import type { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import { PREFIXE_CLE_PLAN_365 } from "./plan-365";
import { PREFIXE_SUSPENSION_PLAN } from "./reprise";

export interface BilanSuspensionPlan365 {
  /** Jobs du plan trouvés en file (statut `queued`). */
  readonly trouves: number;
  /** Jobs retirés de la file et passés en `cancelled` (suspendus). */
  readonly suspendus: number;
  /** Jobs laissés tels quels : déjà pris par le worker, ou file illisible (rien n'est supposé). */
  readonly ignores: number;
}

/** États BullMQ où le retrait est sûr : le worker n'a pas encore pris le job. */
const ETATS_RETRAIT_SUR: ReadonlyArray<string> = ["waiting", "delayed", "prioritized", "paused"];

export async function suspendreJobsEnFilePlan365(
  queue: Queue | null,
  motif = "retour arrière demandé",
): Promise<BilanSuspensionPlan365> {
  const lignes = await prisma.contentGenJob.findMany({
    where: { idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 }, status: "queued" },
    select: { id: true },
  });
  // Sans file joignable, rien n'est suspendu : écrire « annulé » en base sans retirer le job de
  // Redis laisserait le worker le traiter quand même.
  if (!queue) return { trouves: lignes.length, suspendus: 0, ignores: lignes.length };
  let suspendus = 0;
  for (const { id } of lignes) {
    // 1. Retirer de la file AVANT de toucher la base : un job que le worker a déjà pris
    //    (ou une file injoignable) reste intact.
    try {
      const bj = await queue.getJob(`gen-${id}`);
      if (bj) {
        const etat = await bj.getState();
        if (!ETATS_RETRAIT_SUR.includes(etat)) continue;
        await bj.remove();
      }
    } catch {
      continue;
    }
    // 2. Garde l'état de départ : si le worker l'a pris entre-temps, rien n'est écrit.
    const r = await prisma.contentGenJob.updateMany({
      where: {
        id,
        status: "queued",
        idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
      },
      data: {
        status: "cancelled",
        completedAt: new Date(),
        errorMessage: `${PREFIXE_SUSPENSION_PLAN}: ${motif}`.slice(0, 500),
      },
    });
    if (r.count === 1) suspendus += 1;
  }
  return { trouves: lignes.length, suspendus, ignores: lignes.length - suspendus };
}
