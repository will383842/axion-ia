/**
 * Tâche `stats-exploration-gsc` (H12), hebdomadaire, ÉTEINTE par défaut.
 *
 * Interrupteurs : `CONTENT_PILOTAGE_SEO` (vérifié par le worker) et `EXPLORATION_STATS_GSC_ENABLED`
 * (`"true"` exact), lu ICI avant toute lecture de fichier ou de base. Source : l'export CSV
 * « Statistiques d'exploration » de la Search Console, déposé à la main au chemin
 * `EXPLORATION_GSC_CSV` (l'API ne les expose pas). Aucune migration : un instantané remplacé à
 * chaque passage sous la clé `exploration_stats_gsc` de `content_gen_config`.
 * L'alerte (baisse > 30 %) est émise par la tâche « alertes » à partir de cet instantané.
 * Des nombres et des dates seulement.
 */
import { readFile, stat } from "node:fs/promises";

import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  comparerSemaines,
  JOURS_GARDES,
  lireCsvStatsExploration,
  type ComparaisonExploration,
  type JourExploration,
} from "./stats-gsc";

export const CLE_STATS_EXPLORATION_GSC = "exploration_stats_gsc";
const OCTETS_MAX = 2 * 1024 * 1024;

export type IssueStatsExploration =
  | { readonly tache: "stats-exploration-gsc"; readonly issue: "saute"; readonly motif: string }
  | {
      readonly tache: "stats-exploration-gsc";
      readonly issue: "fait";
      readonly jours: number;
      readonly baisse: number | null;
    };

export interface InstantaneStatsExploration {
  readonly importeLe: string;
  readonly jours: readonly JourExploration[];
  readonly comparaison: ComparaisonExploration | null;
}

export interface DepsStatsExploration {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
  /** Lecture du fichier ; `null` si absent, illisible ou trop gros. */
  readonly lireFichier?: (chemin: string) => Promise<string | null>;
}

async function lireFichierBorne(chemin: string): Promise<string | null> {
  try {
    if ((await stat(chemin)).size > OCTETS_MAX) return null;
    return await readFile(chemin, "utf8");
  } catch {
    return null;
  }
}

export async function tacheStatsExplorationGsc(
  deps: DepsStatsExploration,
): Promise<IssueStatsExploration> {
  const env = deps.env ?? process.env;
  const t = "stats-exploration-gsc" as const;
  if (env["EXPLORATION_STATS_GSC_ENABLED"] !== "true") {
    return { tache: t, issue: "saute", motif: "stats_exploration_eteinte" };
  }
  const chemin = env["EXPLORATION_GSC_CSV"];
  if (!chemin) return { tache: t, issue: "saute", motif: "fichier_non_configure" };
  const texte = await (deps.lireFichier ?? lireFichierBorne)(chemin);
  if (texte === null) return { tache: t, issue: "saute", motif: "fichier_illisible" };
  const lecture = lireCsvStatsExploration(texte);
  // Un fichier refusé ne remplace JAMAIS l'instantané précédent.
  if (lecture.refus) return { tache: t, issue: "saute", motif: lecture.refus };
  const jours = lecture.jours.slice(-JOURS_GARDES);
  const comparaison = comparerSemaines(jours);
  const valeur: InstantaneStatsExploration = {
    importeLe: (deps.maintenant ?? (() => new Date()))().toISOString(),
    jours,
    comparaison,
  };
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_STATS_EXPLORATION_GSC },
    create: {
      key: CLE_STATS_EXPLORATION_GSC,
      value: valeur as unknown as object,
      description: "Statistiques d'exploration Search Console (H12), export CSV",
    },
    update: { value: valeur as unknown as object },
  });
  return { tache: t, issue: "fait", jours: jours.length, baisse: comparaison?.baisse ?? null };
}
