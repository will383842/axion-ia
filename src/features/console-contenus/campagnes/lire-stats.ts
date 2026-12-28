// Chiffres des cartes de campagne (lecture seule). DEUX requêtes en tout, jamais une par carte.
// La dépense est celle enregistrée sur les travaux, tous statuts compris (un échec coûte aussi) ;
// un travail sans `costUsd` compte pour 0.

import "server-only";
import { prisma } from "@/lib/prisma";
import { filtreARelire } from "../compteurs-donnees";

export interface StatsCampagne {
  readonly depenseUsd: number;
  readonly echecs: number;
  readonly bloques: number;
  readonly annules: number;
  readonly aRelire: number;
}

export const STATS_VIDES: StatsCampagne = {
  depenseUsd: 0,
  echecs: 0,
  bloques: 0,
  annules: 0,
  aRelire: 0,
};

/** Une panne de lecture remonte : l'appelant l'écrit, il n'affiche jamais des zéros. */
export async function lireStatsCampagnes(
  ids: ReadonlyArray<string>,
): Promise<ReadonlyMap<string, StatsCampagne>> {
  if (ids.length === 0) return new Map();
  const campaignId = { in: [...ids] };
  const [parStatut, aRelire] = await Promise.all([
    prisma.contentGenJob.groupBy({
      by: ["campaignId", "status"],
      where: { campaignId },
      _sum: { costUsd: true },
      _count: { _all: true },
    }),
    prisma.contentGenJob.groupBy({
      by: ["campaignId"],
      where: { AND: [{ campaignId }, filtreARelire()] },
      _count: { _all: true },
    }),
  ]);

  const stats = new Map(ids.map((id) => [id, { ...STATS_VIDES }]));
  for (const l of parStatut) {
    const s = l.campaignId ? stats.get(l.campaignId) : undefined;
    if (!s) continue;
    s.depenseUsd += Number(l._sum.costUsd ?? 0);
    if (l.status === "failed") s.echecs += l._count._all;
    if (l.status === "cancelled") s.annules += l._count._all;
    if (l.status === "quarantined_critical" || l.status === "quarantined_factcheck") {
      s.bloques += l._count._all;
    }
  }
  for (const l of aRelire) {
    const s = l.campaignId ? stats.get(l.campaignId) : undefined;
    if (s) s.aRelire = l._count._all;
  }
  return stats;
}
