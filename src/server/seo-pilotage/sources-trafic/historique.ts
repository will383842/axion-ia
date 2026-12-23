/**
 * R18 — historique hebdomadaire (jamais écrasé) et mise en forme pour l'écran. Des noms de sources
 * et des nombres seulement.
 */
import type { SemaineSources } from "./types";

/** Deux ans de semaines. */
export const SEMAINES_MAX = 104;

export function ajouterSemaine(
  historique: ReadonlyArray<SemaineSources>,
  semaine: SemaineSources,
): SemaineSources[] {
  return [...historique.filter((s) => s.debut !== semaine.debut), semaine]
    .sort((a, b) => a.debut.localeCompare(b.debut))
    .slice(-SEMAINES_MAX);
}

export interface SourcesEcran {
  readonly semaines: ReadonlyArray<string>;
  readonly series: ReadonlyArray<{ readonly source: string; readonly visites: number[] }>;
  /** Passages d'Applebot sur 7 jours (relevé des robots) ; `null` = illisible ou sans relevé. */
  readonly robotsApple: number | null;
}

export function construireSourcesEcran(
  historique: ReadonlyArray<SemaineSources>,
  applebot: ReadonlyArray<{ readonly date: Date; readonly nombre: number }> | null,
): SourcesEcran {
  const sources = [...new Set(historique.flatMap((s) => s.lignes.map((l) => l.source)))].sort();
  return {
    semaines: historique.map((s) => s.debut),
    series: sources.map((source) => ({
      source,
      visites: historique.map((s) => s.lignes.find((l) => l.source === source)?.visites ?? 0),
    })),
    robotsApple:
      applebot && applebot.length > 0 ? applebot.reduce((t, l) => t + l.nombre, 0) : null,
  };
}

export async function lireSourcesEcran(
  prisma: {
    readonly contentGenConfig: { findUnique(a: never): Promise<{ value: unknown } | null> };
    readonly robotIaJour: { findMany(a: never): Promise<unknown[]> };
  },
  cle: string,
  maintenant: Date,
): Promise<SourcesEcran | null> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: cle } } as never);
    const h = (ligne?.value as { historique?: unknown } | null)?.historique;
    let apple: Array<{ date: Date; nombre: number }> | null = null;
    try {
      apple = (await prisma.robotIaJour.findMany({
        where: {
          robot: { startsWith: "Applebot" },
          date: { gte: new Date(maintenant.getTime() - 7 * 86_400_000) },
        },
        select: { date: true, nombre: true },
        take: 1000,
      } as never)) as Array<{ date: Date; nombre: number }>;
    } catch {
      apple = null;
    }
    return construireSourcesEcran(Array.isArray(h) ? (h as SemaineSources[]) : [], apple);
  } catch {
    return null;
  }
}
