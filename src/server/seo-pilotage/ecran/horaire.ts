/**
 * Courbe horaire de l'onglet « Aujourd'hui » (P-gsc-4) : relevé `gsc:horaire` joint au journal des
 * mises en ligne. LECTURE SEULE. Sans relevé récent (tâche éteinte), rien n'est affiché.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import {
  lireDeploiementsEntre,
  type DeploiementLu,
} from "../adaptateur/axion-server-deploiement-journal";
import { CLE_HORAIRE, type PointHoraire } from "../ingestion/horaire";

const HEURE_MS = 3_600_000;
/** Au-delà, le relevé est périmé (tâche éteinte ou en panne) : il n'est plus montré. */
export const AGE_MAX_RELEVE_MS = 24 * HEURE_MS;

export interface MiseEnLigne {
  readonly sha: string;
  readonly le: string;
  readonly prs: ReadonlyArray<number>;
}

export interface VueHoraire {
  readonly calculeLe: string;
  readonly points: ReadonlyArray<PointHoraire>;
  readonly misesEnLigne: ReadonlyArray<MiseEnLigne>;
}

function estPoint(p: unknown): p is PointHoraire {
  const x = p as Partial<PointHoraire> | null;
  return (
    typeof x?.heure === "string" &&
    !Number.isNaN(Date.parse(x.heure)) &&
    typeof x.clics === "number" &&
    typeof x.impressions === "number"
  );
}

export function construireHoraire(
  valeur: unknown,
  deploiements: ReadonlyArray<DeploiementLu>,
  maintenant: Date,
): VueHoraire | null {
  const v = valeur as { calculeLe?: unknown; points?: unknown } | null | undefined;
  if (typeof v?.calculeLe !== "string" || !Array.isArray(v.points)) return null;
  if (!(maintenant.getTime() - Date.parse(v.calculeLe) <= AGE_MAX_RELEVE_MS)) return null;
  const points = v.points.filter(estPoint);
  if (points.length === 0) return null;
  const debut = Date.parse(points[0]!.heure);
  const fin = Date.parse(points[points.length - 1]!.heure) + HEURE_MS;
  const vus = new Set<string>();
  const misesEnLigne: MiseEnLigne[] = [];
  for (const d of deploiements) {
    const t = d.creeLe.getTime();
    if (t < debut || t >= fin || vus.has(d.sha)) continue;
    vus.add(d.sha);
    misesEnLigne.push({ sha: d.sha.slice(0, 7), le: d.creeLe.toISOString(), prs: d.prs });
  }
  return { calculeLe: v.calculeLe, points, misesEnLigne };
}

export async function lireHoraire(
  prisma: Pick<PrismaClient, "contentGenConfig"> & Partial<Pick<PrismaClient, "seoDeploiement">>,
  maintenant: Date,
): Promise<VueHoraire | null> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_HORAIRE } });
    if (!ligne) return null;
    const { lignes } = await lireDeploiementsEntre(
      prisma,
      new Date(maintenant.getTime() - 96 * HEURE_MS),
      maintenant,
    );
    return construireHoraire(ligne.value, lignes, maintenant);
  } catch {
    return null;
  }
}
