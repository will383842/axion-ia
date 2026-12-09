// « À appeler » — LECTURE des appels déjà notés, en une requête pour toute la liste.
//
// Jamais les notes (chiffrées, réservées à la fiche). Table pas encore migrée (fenêtre app/worker,
// Prisma P2021) : personne n'a été appelé. Pas de `server-only` : le passage quotidien (worker)
// importe ce module.

import { prisma } from "@/lib/prisma";
import {
  AUCUN_APPEL,
  DECISIONS_APPEL,
  type DecisionAppel,
  type ResumeAppels,
} from "@/lib/commercial-application/a-appeler";

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

/** AAAA-MM-JJ d'une colonne `date` (minuit UTC). */
function jourDeLaColonne(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

/** Le résumé des appels de chaque dossier ; clé absente = aucun appel. */
export async function lireAppelsListe(
  apporteurIds: readonly string[],
): Promise<Map<string, ResumeAppels>> {
  const resultat = new Map<string, ResumeAppels>();
  if (apporteurIds.length === 0) return resultat;
  try {
    const lignes = await prisma.apporteurAppel.findMany({
      where: { apporteurId: { in: [...apporteurIds] } },
      orderBy: { appeleAt: "desc" },
      select: { id: true, apporteurId: true, appeleAt: true, decision: true, revoirLe: true },
    });
    const nombres = new Map<string, number>();
    for (const l of lignes) nombres.set(l.apporteurId, (nombres.get(l.apporteurId) ?? 0) + 1);
    for (const l of lignes) {
      if (resultat.has(l.apporteurId)) continue; // tri décroissant : la première est la dernière
      const decision = DECISIONS_APPEL.includes(l.decision as DecisionAppel)
        ? (l.decision as DecisionAppel)
        : "rappeler";
      resultat.set(l.apporteurId, {
        nombre: nombres.get(l.apporteurId) ?? 1,
        dernier: {
          id: l.id,
          appeleAt: l.appeleAt,
          decision,
          revoirLe: jourDeLaColonne(l.revoirLe),
        },
      });
    }
    return resultat;
  } catch (err) {
    if (tableAbsente(err)) return resultat;
    throw err;
  }
}

export function appelsDe(m: ReadonlyMap<string, ResumeAppels>, id: string): ResumeAppels {
  return m.get(id) ?? AUCUN_APPEL;
}
