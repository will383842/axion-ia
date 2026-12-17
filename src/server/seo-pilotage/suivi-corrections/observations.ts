/**
 * Lecture de l'état Google d'une adresse (V4-2). LECTURE SEULE.
 * Source : `SeoUrlConnue.dernierCode` (K1) quand la table existe et que l'adresse y est inspectée ;
 * sinon la dernière `GscInspection` de l'adresse (repli via `estTableAbsente`, la tâche marche donc
 * AVANT et APRÈS K1). Une adresse sans aucune donnée n'a pas d'entrée : l'appelant dit « inconnue ».
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estTableAbsente } from "../interrupteur";
import { codeMotif } from "../motifs";
import type { ObservationAdresse } from "./comparer";

export type DepsObservations = Pick<PrismaClient, "seoUrlConnue" | "gscInspection">;
const LOT = 500;

function lots<T>(l: ReadonlyArray<T>): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < l.length; i += LOT) out.push(l.slice(i, i + LOT));
  return out;
}

export async function lireObservations(
  prisma: DepsObservations,
  chemins: ReadonlyArray<string>,
): Promise<Map<string, ObservationAdresse>> {
  const out = new Map<string, ObservationAdresse>();
  const uniques = [...new Set(chemins)];
  for (const lot of lots(uniques)) {
    try {
      const l = await prisma.seoUrlConnue.findMany({
        where: { chemin: { in: lot } },
        select: { chemin: true, dernierCode: true, inspecteLe: true },
      });
      for (const x of l) {
        if (x.dernierCode && x.inspecteLe) {
          out.set(x.chemin, { code: x.dernierCode, inspecteLe: x.inspecteLe.toISOString() });
        }
      }
    } catch (e) {
      if (!estTableAbsente(e)) throw e;
    }
  }
  const restantes = uniques.filter((c) => !out.has(c));
  for (const lot of lots(restantes)) {
    const l = await prisma.gscInspection.findMany({
      where: { chemin: { in: lot }, couverture: { not: null } },
      orderBy: { inspecteLe: "desc" },
      select: { chemin: true, couverture: true, inspecteLe: true },
    });
    for (const x of l) {
      if (out.has(x.chemin) || !x.couverture) continue; // la plus récente d'abord
      out.set(x.chemin, { code: codeMotif(x.couverture), inspecteLe: x.inspecteLe.toISOString() });
    }
  }
  return out;
}
