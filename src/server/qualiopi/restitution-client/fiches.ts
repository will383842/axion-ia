/**
 * Espace client (ADR 0086, lot L8) : les fiches d'une session, et la fiche principale de chacune. Partagé par
 * la publication des restitutions et par la moyenne publique.
 */
import { prisma } from "@/lib/prisma";

/** Au-delà, la chaîne de fusions est illisible. */
const CHAINE_MAX = 10;

/** En inter, le client de la session ne dit rien de ses inscrits. */
export function fichesRattachees(s: {
  readonly interEntreprises: boolean;
  readonly clientId: string | null;
  readonly enrollments: ReadonlyArray<{ readonly clientId: string | null }>;
}): string[] {
  const ids = [
    ...(s.interEntreprises ? [] : [s.clientId]),
    ...s.enrollments.map((i) => i.clientId),
  ];
  return [...new Set(ids.filter((id) => id !== null))];
}

/**
 * Pour chaque fiche, celle qui n'est absorbée par aucune autre ; `null` si la chaîne est illisible. Une
 * requête par étage de fusion, quel que soit le nombre de fiches.
 */
export async function fichesPrincipales(
  ids: readonly string[],
): Promise<ReadonlyMap<string, string | null>> {
  const principales = new Map<string, string | null>(ids.map((id) => [id, id]));
  let front = [...principales.keys()];
  for (let tour = 0; front.length > 0; tour++) {
    const illisible = tour >= CHAINE_MAX;
    const fusions = illisible
      ? []
      : await prisma.clientFusion.findMany({
          where: { absorbeId: { in: front }, defaiteLe: null },
          select: { absorbeId: true, absorbantId: true },
        });
    const absorbante = new Map(fusions.map((f) => [f.absorbeId, f.absorbantId]));
    const suivant = new Set<string>();
    for (const [id, courante] of principales) {
      if (courante === null || !front.includes(courante)) continue;
      const vers = illisible ? null : absorbante.get(courante);
      if (vers === undefined) continue;
      principales.set(id, vers);
      if (vers !== null) suivant.add(vers);
    }
    front = [...suivant];
  }
  return principales;
}
