/**
 * Lecture seule des statistiques de la boucle qualité (aucune écriture, aucune migration).
 * Calcul pur dans `stats-boucle-qualite.ts`.
 */

import { prisma } from "@/lib/prisma";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { FENETRE_STATS_JOURS, calculerStatsBoucle, type StatsBoucle } from "./stats-boucle-qualite";

export const LIMITE_LIGNES = 5000;

export interface StatsBoucleAvecMois {
  readonly stats: StatsBoucle;
  /** Cumul du mois courant (clé `quality_loop_month_spent`), `null` si illisible ou d'un autre mois. */
  readonly coutMoisUsd: number | null;
  readonly tronque: boolean;
}

export async function lireStatsBoucle(
  seuilMin: number,
  cible: number,
  maintenant: Date = new Date(),
): Promise<StatsBoucleAvecMois> {
  const depuis = new Date(maintenant.getTime() - FENETRE_STATS_JOURS * 86_400_000);
  const lignesBrutes = await prisma.generationLog.findMany({
    where: { step: "quality_loop_pass", timestamp: { gte: depuis } },
    select: { jobId: true, timestamp: true, metadata: true },
    // Du plus récent au plus ancien : une troncature perd les lignes les plus ANCIENNES de la fenêtre.
    orderBy: { timestamp: "desc" },
    take: LIMITE_LIGNES + 1,
  });
  const tronque = lignesBrutes.length > LIMITE_LIGNES;
  const lignes = lignesBrutes
    .slice(0, LIMITE_LIGNES)
    .reverse()
    .map((l) => ({
      jobId: l.jobId,
      horodatage: l.timestamp,
      metadata: l.metadata,
    }));
  const ids = [...new Set(lignes.map((l) => l.jobId))];
  const jobs =
    ids.length === 0
      ? []
      : await prisma.contentGenJob.findMany({
          where: { id: { in: ids } },
          select: { id: true, qualityScore: true, qualityImprovementAttempts: true },
        });
  let coutMoisUsd: number | null = null;
  try {
    const brut = await readContentGenConfigDirect<unknown>("quality_loop_month_spent", null);
    const o = typeof brut === "object" && brut !== null ? (brut as Record<string, unknown>) : null;
    const mois = `${maintenant.getUTCFullYear()}-${String(maintenant.getUTCMonth() + 1).padStart(2, "0")}`;
    if (o && o["month"] === mois && typeof o["usd"] === "number" && Number.isFinite(o["usd"])) {
      coutMoisUsd = o["usd"];
    }
  } catch {
    coutMoisUsd = null;
  }
  return {
    stats: calculerStatsBoucle({ lignes, jobs, seuilMin, cible, coutMoisUsd }),
    coutMoisUsd,
    tronque,
  };
}
