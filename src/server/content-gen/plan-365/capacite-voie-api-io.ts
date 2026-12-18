/**
 * Plan 365 — capacité de la voie API de la chaîne (lecture seule, aucune migration).
 *
 * La voie API n'accepte que `contenusApiParJour` contenus par jour (2 par défaut). Le plan doit
 * borner sa cadence à cette capacité, sinon le surplus part en « chaine_reportee » sans qu'on le voie.
 */

import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { PREFIXE_CLE_PLAN_365, jourParis } from "./plan-365";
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

/**
 * Jobs du plan en file que la chaîne a reportés AVANT aujourd'hui : ils se réveillent aujourd'hui
 * (7 h + étalement) et prendront une place du jour. Ceux reportés aujourd'hui (`updatedAt` >= début
 * du jour de Paris) se réveillent demain : ils ne sont pas comptés.
 */
export function compterReportesVoieApiPlan365(debutJour: Date): Promise<number> {
  return prisma.contentGenJob.count({
    where: {
      idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
      status: "queued",
      errorMessage: { startsWith: "chaine_reportee" },
      updatedAt: { lt: debutJour },
    },
  });
}

/**
 * Places de la voie API déjà prises aujourd'hui : cardinal de l'ensemble Redis
 * `chaine:api:jour:<jour de Paris>` (même clé que `prendrePlaceDuJour`, execution-io.ts). Les
 * reportés réveillés y figurent, donc ne sont plus « en file ». Lecture échouée → `null` : on ne
 * bloque pas le tick sur une panne Redis (la voie API reporte elle-même le surplus, visible).
 */
export async function placesPrisesVoieApiAujourdhui(
  maintenant: Date = new Date(),
): Promise<number | null> {
  try {
    const n = await redis.scard(`chaine:api:jour:${jourParis(maintenant)}`);
    return Number.isFinite(n) ? Number(n) : null;
  } catch {
    return null;
  }
}
