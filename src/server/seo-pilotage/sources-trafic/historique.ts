/**
 * R18 — historique hebdomadaire (jamais écrasé) et mise en forme pour l'écran. Des noms de sources
 * et des nombres seulement.
 */
import type { SemaineSources } from "./types";

/** Deux ans de semaines. */
export const SEMAINES_MAX = 104;

export const seChevauchent = (
  a: Pick<SemaineSources, "debut" | "fin">,
  b: Pick<SemaineSources, "debut" | "fin">,
): boolean => a.debut <= b.fin && a.fin >= b.debut;

function jours(s: Pick<SemaineSources, "debut" | "fin">): number[] {
  const sortie: number[] = [];
  for (let t = Date.parse(s.debut); t <= Date.parse(s.fin); t += 86_400_000) sortie.push(t);
  return sortie;
}

/**
 * La semaine ajoutée remplace celle qui commence le même jour, et toute semaine dont CHAQUE jour est
 * couvert par les autres. Un recouvrement partiel est gardé : sinon un second passage avant 7 jours
 * efface des jours que rien d'autre ne couvre. Chaque point reste un total sur 7 jours, jamais sommé.
 */
export function ajouterSemaine(
  historique: ReadonlyArray<SemaineSources>,
  semaine: SemaineSources,
): SemaineSources[] {
  let gardees = [...historique.filter((s) => s.debut !== semaine.debut), semaine].sort((a, b) =>
    a.debut.localeCompare(b.debut),
  );
  // Les plus récentes d'abord : une semaine intermédiaire s'efface avant les régulières.
  for (const s of [...gardees].reverse()) {
    if (s === semaine) continue;
    const couverts = new Set(gardees.filter((x) => x !== s).flatMap(jours));
    if (jours(s).every((j) => couverts.has(j))) gardees = gardees.filter((x) => x !== s);
  }
  return gardees.slice(-SEMAINES_MAX);
}

export interface SourcesEcran {
  readonly semaines: ReadonlyArray<string>;
  readonly series: ReadonlyArray<{ readonly source: string; readonly visites: number[] }>;
  /** Passages d'Applebot sur 7 jours (relevé des robots) ; `null` = illisible ou sans relevé. */
  readonly robotsApple: number | null;
  /** Dernière semaine gardée terminée depuis plus de 15 jours. */
  readonly perime: boolean;
}

export const PEREMPTION_SOURCES_JOURS = 15;

export function construireSourcesEcran(
  historique: ReadonlyArray<SemaineSources>,
  applebot: ReadonlyArray<{ readonly date: Date; readonly nombre: number }> | null,
  maintenant: Date,
): SourcesEcran {
  const fin = historique[historique.length - 1]?.fin;
  const jour = Date.parse(maintenant.toISOString().slice(0, 10));
  const sources = [...new Set(historique.flatMap((s) => s.lignes.map((l) => l.source)))].sort();
  return {
    semaines: historique.map((s) => s.debut),
    series: sources.map((source) => ({
      source,
      visites: historique.map((s) => s.lignes.find((l) => l.source === source)?.visites ?? 0),
    })),
    robotsApple:
      applebot && applebot.length > 0 ? applebot.reduce((t, l) => t + l.nombre, 0) : null,
    perime: fin !== undefined && jour - Date.parse(fin) > PEREMPTION_SOURCES_JOURS * 86_400_000,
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
          // Le relevé des robots écrit le jeton en minuscules (`classerUserAgent`).
          robot: { startsWith: "applebot" },
          date: { gte: new Date(maintenant.getTime() - 7 * 86_400_000) },
        },
        select: { date: true, nombre: true },
        take: 1000,
      } as never)) as Array<{ date: Date; nombre: number }>;
    } catch {
      apple = null;
    }
    return construireSourcesEcran(
      Array.isArray(h) ? (h as SemaineSources[]) : [],
      apple,
      maintenant,
    );
  } catch {
    return null;
  }
}
