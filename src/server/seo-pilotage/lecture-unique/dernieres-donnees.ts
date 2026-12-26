/**
 * Date des dernières données ÉCRITES par chaque tâche des feux de la Santé. Lecture seule.
 *
 * Sert quand l'issue du dernier passage est inconnue : la file ne garde que 50 réussites (quelques
 * heures) et le registre des passages (`derniers-passages.ts`) part vide. Une date de données ne dit PAS
 * que la tâche a réussi : le feu reste « indisponible ». Source vide ou illisible : tâche absente.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLE_CONFIG_CITABILITE } from "../citabilite/tache";
import { CLE_TENDANCES_INDEXATION } from "../ecran/tendances-indexation";
import { CLE_EXPLORATION } from "../exploration/tache";
import { CLE_EXPLORATION_DOSSIERS } from "../exploration/tache-dossiers";
import { CLE_CONFIG_HOTE } from "../hote/tache";
import { jourParis } from "../inventaire/tache";
import { CLE_JOURNAL_MOTIFS } from "../motifs/compte-jour";
import { CLE_CONFIG_SONDES } from "../sondes/tache";
import { CLE_INSTANTANE_SOURCES_SITE } from "../sources-site/tache";

/** Relevés gardés dans `content_gen_config`, que leur tâche est seule à écrire. */
const CLES: Readonly<Record<string, string>> = {
  [CLE_TENDANCES_INDEXATION]: "tendances-indexation",
  [CLE_JOURNAL_MOTIFS]: "motifs-jour",
  [CLE_EXPLORATION]: "exploration",
  [CLE_EXPLORATION_DOSSIERS]: "exploration-dossiers",
  [CLE_CONFIG_SONDES]: "sondes",
  [CLE_CONFIG_HOTE]: "hote",
  [CLE_CONFIG_CITABILITE]: "citabilite",
  [CLE_INSTANTANE_SOURCES_SITE]: "sources-site",
};

export type LecteurDernieresDonnees = Pick<
  PrismaClient,
  | "contentGenConfig"
  | "gscImportRun"
  | "gscInspection"
  | "robotIaJour"
  | "geoPanelReponse"
  | "bingPageSemaine"
  | "seoOpportunite"
  | "seoModification"
  | "seoUrlConnue"
>;

/** Tâche → jour (`AAAA-MM-JJ`, heure de Paris) de ses dernières données. */
export async function lireDernieresDonnees(
  db: LecteurDernieresDonnees,
): Promise<Record<string, string>> {
  const sources: ReadonlyArray<() => Promise<ReadonlyArray<readonly [string, Date | null]>>> = [
    async () =>
      (
        await db.contentGenConfig.findMany({
          where: { key: { in: Object.keys(CLES) } },
          select: { key: true, updatedAt: true },
        })
      ).map((l) => [CLES[l.key]!, l.updatedAt] as const),
    async () => {
      const r = await db.gscImportRun.aggregate({
        where: { typeRecherche: "web", statut: "reussi" },
        _max: { jour: true },
      });
      return [["ingestion-gsc", r._max.jour]];
    },
    async () => {
      const r = await db.gscInspection.aggregate({ _max: { inspecteLe: true } });
      return [["inspection", r._max.inspecteLe]];
    },
    async () => {
      const r = await db.robotIaJour.aggregate({ _max: { creeLe: true } });
      return [["robots-ia", r._max.creeLe]];
    },
    async () => {
      const r = await db.geoPanelReponse.aggregate({ _max: { creeLe: true } });
      return [["panel-geo", r._max.creeLe]];
    },
    async () => {
      const r = await db.bingPageSemaine.aggregate({ _max: { creeLe: true } });
      return [["bing-releve", r._max.creeLe]];
    },
    async () => {
      const r = await db.seoOpportunite.aggregate({
        where: { detecteur: { not: "m" } },
        _max: { creeLe: true },
      });
      return [["opportunites", r._max.creeLe]];
    },
    async () => {
      const r = await db.seoModification.aggregate({
        where: { origine: { startsWith: "opportunite:" } },
        _max: { proposeeLe: true },
      });
      return [["propositions", r._max.proposeeLe]];
    },
    async () => {
      const l = await db.seoUrlConnue.findFirst({
        where: { vuSiteRouteLe: { not: null } },
        orderBy: { vuSiteRouteLe: "desc" },
        select: { vuSiteRouteLe: true },
      });
      return [["inventaire-urls", l?.vuSiteRouteLe ?? null]];
    },
  ];
  const lues = await Promise.all(sources.map((lire) => lire().catch(() => [])));
  const sortie: Record<string, string> = {};
  for (const [tache, le] of lues.flat()) if (le) sortie[tache] = jourParis(le);
  return sortie;
}
