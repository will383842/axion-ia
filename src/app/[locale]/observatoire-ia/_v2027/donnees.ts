import { COMPANY_SIZE_VALUES, REGION_SLUGS, SECTOR_SLUGS } from "@/content/observatoire/questions";
import {
  aggregateBarometer,
  countRealResponses,
  emptySnapshotPayload,
  readLatestSnapshot,
  readSnapshotHistory,
  type BarometerSnapshotPayload,
} from "@/server/observatoire/snapshot";
import { readLatestAnalysis, type BarometerAnalysisRecord } from "@/server/observatoire/analysis";
import { prisma } from "@/lib/prisma";

const isBuildStub = () => process.env.DATABASE_URL?.includes("stub.invalid") === true;

function single(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.length > 0 ? s : null;
}

export interface DonneesObservatoire {
  filtre: { size: string | null; sector: string | null; region: string | null };
  filtre_actif: boolean;
  payload: BarometerSnapshotPayload | null;
  /** Réponses réelles (hors fixtures de démonstration) : sans elles, aucune part n'est affichée. */
  reelles: number;
  total: number;
  aDesDonnees: boolean;
  analyse: BarometerAnalysisRecord | null;
  historique: Awaited<ReturnType<typeof readSnapshotHistory>>;
}

/**
 * Mêmes sources et mêmes règles que l'ancienne page : snapshot (vue par défaut), agrégation à la demande (vue filtrée),
 * jamais de chiffre fabriqué. Ajout : sans réponse RÉELLE, rien n'est affiché (le snapshot peut contenir des fixtures `seed:`).
 */
export async function chargerObservatoire(
  sp: Record<string, string | string[] | undefined>,
): Promise<DonneesObservatoire> {
  const rawSize = single(sp["size"]);
  const rawSector = single(sp["sector"]);
  const rawRegion = single(sp["region"]);
  const size =
    rawSize && (COMPANY_SIZE_VALUES as readonly string[]).includes(rawSize) ? rawSize : null;
  const sector = rawSector && SECTOR_SLUGS.includes(rawSector) ? rawSector : null;
  const region = rawRegion && REGION_SLUGS.includes(rawRegion) ? rawRegion : null;
  const filtre_actif = Boolean(size || sector || region);
  const stub = isBuildStub();

  const reelles = stub ? 0 : await countRealResponses().catch(() => 0);
  // Réponses de démonstration encore en base (échec de lecture = on suppose qu'il y en a : agrégation propre).
  const demonstration = stub
    ? 0
    : await prisma.barometerResponse
        .count({ where: { visitorId: { startsWith: "seed:" } } })
        .catch(() => 1);
  const instantane = filtre_actif || stub ? null : await readLatestSnapshot();
  // Le relevé mélange les réponses de démonstration (`seed:`) aux réelles : on ne l'affiche que si la base n'en
  // contient aucune et qu'il ne compte pas plus de réponses que les réelles ; sinon on agrège à la demande en
  // écartant les réponses de démonstration (le seul test du total laissait passer un relevé mélangé dès que
  // les réponses réelles dépassaient son total).
  const relevePropre =
    instantane !== null && demonstration === 0 && instantane.totalResponses <= reelles;
  const payload: BarometerSnapshotPayload | null = stub
    ? emptySnapshotPayload()
    : relevePropre
      ? instantane
      : reelles > 0
        ? await aggregateBarometer({ companySize: size, sector, region, sansSeed: true })
        : null;
  const total = payload?.totalResponses ?? 0;
  const aDesDonnees = reelles > 0 && total > 0;
  const global = !filtre_actif;
  const analyse = global && !stub && relevePropre ? await readLatestAnalysis() : null;
  const historique =
    global && !stub && relevePropre ? await readSnapshotHistory(60).catch(() => []) : [];

  return {
    filtre: { size, sector, region },
    filtre_actif,
    payload,
    reelles,
    total,
    aDesDonnees,
    analyse,
    historique,
  };
}
