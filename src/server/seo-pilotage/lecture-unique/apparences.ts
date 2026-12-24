/**
 * Lecture de l'archive des « résultats enrichis » (P-mesure-2), partagée par l'alerte et l'écran.
 * LECTURE SEULE. `null` = illisible ou table absente (jamais un faux zéro).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { JOURS_RECENTS, JOURS_REFERENCE, type ApparenceJourLue } from "../alertes/apparences";
import { ajouterJours, enDate, enJour } from "../ingestion/dates";

export const JOURS_LUS_APPARENCES = 60;
export const CLE_APPARENCES_COMPLET = "gsc:apparences:complet";
/** Repère plus vieux que cela (relevé en panne) : ignoré. */
const REPERE_MAX_MS = 48 * 3_600_000;

/** Dernier jour récent complet noté par le relevé ; `null` = inconnu, périmé ou illisible. */
export async function lireCompletJusquau(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date,
): Promise<string | null> {
  try {
    const l = await prisma.contentGenConfig.findUnique({ where: { key: CLE_APPARENCES_COMPLET } });
    const v = l?.value as { jusquau?: unknown; calculeLe?: unknown } | null | undefined;
    if (typeof v?.jusquau !== "string" || typeof v.calculeLe !== "string") return null;
    return maintenant.getTime() - Date.parse(v.calculeLe) <= REPERE_MAX_MS ? v.jusquau : null;
  } catch {
    return null;
  }
}

export async function lireApparencesBrutes(
  prisma: Partial<Pick<PrismaClient, "gscApparenceJour">>,
  maintenant: Date,
): Promise<ApparenceJourLue[] | null> {
  if (!prisma.gscApparenceJour) return null;
  try {
    const lignes = await prisma.gscApparenceJour.findMany({
      where: { jour: { gte: enDate(ajouterJours(enJour(maintenant), -JOURS_LUS_APPARENCES)) } },
      select: { jour: true, type: true, clics: true, impressions: true, provisoire: true },
      orderBy: { jour: "asc" },
    });
    return lignes.map((l) => ({ ...l, jour: enJour(l.jour) }));
  } catch (err) {
    // Jamais un silence sans trace : l'alerte et l'écran s'en remettent à ce `null`.
    console.warn(
      `[apparences-gsc] archive illisible : ${err instanceof Error ? err.name : "erreur"}`,
    );
    return null;
  }
}

export interface TypeEnrichi {
  readonly type: string;
  /** Cumuls des 28 derniers jours définitifs. */
  readonly clics28: number;
  readonly impressions28: number;
  /** Affichages par jour : 3 derniers jours définitifs, et les 28 d'avant (`null` = aucun). */
  readonly moyenne3: number | null;
  readonly reference28: number | null;
  readonly jours: ReadonlyArray<ApparenceJourLue>;
}

export interface VueApparences {
  /** Dernier jour définitif archivé (`null` = archive vide). */
  readonly dernierJour: string | null;
  readonly types: ReadonlyArray<TypeEnrichi>;
}

const moyenne = (l: ReadonlyArray<ApparenceJourLue>): number | null =>
  l.length === 0 ? null : Math.round(l.reduce((s, x) => s + x.impressions, 0) / l.length);

export function construireApparences(lignes: ReadonlyArray<ApparenceJourLue>): VueApparences {
  const parType = new Map<string, ApparenceJourLue[]>();
  for (const l of [...lignes].sort((a, b) => a.jour.localeCompare(b.jour))) {
    parType.set(l.type, [...(parType.get(l.type) ?? []), l]);
  }
  let dernierJour: string | null = null;
  const types = [...parType].map(([type, jours]): TypeEnrichi => {
    const finales = jours.filter((l) => !l.provisoire);
    const fin = finales.at(-1)?.jour ?? null;
    if (fin && (!dernierJour || fin > dernierJour)) dernierJour = fin;
    const mois = finales.slice(-JOURS_REFERENCE);
    return {
      type,
      clics28: mois.reduce((s, x) => s + x.clics, 0),
      impressions28: mois.reduce((s, x) => s + x.impressions, 0),
      moyenne3: moyenne(finales.slice(-JOURS_RECENTS)),
      reference28: moyenne(finales.slice(0, -JOURS_RECENTS).slice(-JOURS_REFERENCE)),
      jours,
    };
  });
  types.sort((a, b) => b.impressions28 - a.impressions28 || a.type.localeCompare(b.type));
  return { dernierJour, types };
}

export async function lireApparencesJour(
  prisma: Partial<Pick<PrismaClient, "gscApparenceJour">>,
  maintenant: Date,
): Promise<VueApparences | null> {
  const lignes = await lireApparencesBrutes(prisma, maintenant);
  return lignes ? construireApparences(lignes) : null;
}
