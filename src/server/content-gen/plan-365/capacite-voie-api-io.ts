/**
 * Plan 365 — capacité de la voie API de la chaîne (lecture seule, aucune migration).
 *
 * La voie API n'accepte que `contenusApiParJour` contenus par jour (2 par défaut). Le plan doit
 * borner sa cadence à cette capacité, sinon le surplus part en « chaine_reportee » sans qu'on le voie.
 */

import { prisma } from "@/lib/prisma";
import { PREFIXE_CLE_PLAN_365 } from "./plan-365";
import { readContentGenConfigDirect } from "../config-store";
import { CLE_REGLAGE_CHAINE, contenusApiParJour, lireReglageChaine } from "../chaine/journee";
import { chaineDoitTraiter } from "../chaine/branchement/selection";

/**
 * Capacité du jour de la voie API si la chaîne traite les jobs du plan (interrupteurs
 * d'environnement, tous les rôles de la voie, réglage console allumé), sinon `null` (aucune borne :
 * ces jobs suivent le chemin d'avant). Réglage illisible = chaîne éteinte = `null`.
 */
export async function capaciteVoieApiPlan365(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<number | null> {
  // Un job du plan porte toujours `inputPayload.plan365` : c'est la seule origine testée ici.
  if (!chaineDoitTraiter({ plan365: {} }, env)) return null;
  try {
    const reglage = lireReglageChaine(
      await readContentGenConfigDirect<unknown>(CLE_REGLAGE_CHAINE, null),
    );
    return reglage.actif ? contenusApiParJour(reglage) : null;
  } catch {
    return null;
  }
}

/** Jobs du plan en file que la chaîne a reportés (ils reprennent seuls et prennent une place du jour). */
export function compterReportesVoieApiPlan365(): Promise<number> {
  return prisma.contentGenJob.count({
    where: {
      idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
      status: "queued",
      errorMessage: { startsWith: "chaine_reportee" },
    },
  });
}
