/**
 * Pages modifiées en attente de réexploration (lot 28) : une modification mesurée (types de
 * `actions/types-mesures.ts`), mise en ligne depuis moins de 21 jours, dont le robot de Google
 * n'est pas encore repassé (dernier passage connu antérieur à la mise en ligne, ou inconnu).
 * Elles passent en tête de la rotation d'inspection : c'est l'inspection qui révèle le passage.
 * Lecture seule. Chemins normalisés seulement, jamais d'URL dans les journaux.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { JOURS_ATTENTE_REEXPLORATION, TYPES_MESURES } from "../actions/types-mesures";
import { normaliserChemin } from "../donnees/chemins";

const LIGNES_MAX = 500;

export async function cheminsEnAttenteReexploration(
  prisma: Pick<PrismaClient, "seoModification" | "gscInspection">,
  maintenant: Date,
): Promise<Set<string>> {
  const depuis = new Date(maintenant.getTime() - JOURS_ATTENTE_REEXPLORATION * 864e5);
  const mods = await prisma.seoModification.findMany({
    where: {
      cibleType: { in: [...TYPES_MESURES] },
      etat: { in: ["appliquee", "mesuree"] },
      appliqueeLe: { not: null, gte: depuis },
      url: { not: null },
    },
    orderBy: { appliqueeLe: "desc" },
    take: LIGNES_MAX,
    select: { url: true, appliqueeLe: true },
  });
  const parChemin = new Map<string, number>();
  for (const m of mods) {
    const c = m.url ? normaliserChemin(m.url) : null;
    if (!c || !m.appliqueeLe) continue;
    parChemin.set(c, Math.max(parChemin.get(c) ?? 0, m.appliqueeLe.getTime()));
  }
  if (parChemin.size === 0) return new Set();
  const vus = await prisma.gscInspection.groupBy({
    by: ["chemin"],
    where: { chemin: { in: [...parChemin.keys()] } },
    _max: { dernierPassageRobot: true },
  });
  const dernier = new Map(vus.map((v) => [v.chemin, v._max.dernierPassageRobot?.getTime() ?? 0]));
  const attente = new Set<string>();
  for (const [chemin, t0] of parChemin) {
    if ((dernier.get(chemin) ?? 0) < t0) attente.add(chemin);
  }
  return attente;
}
