/**
 * « Fiche reçue par le CRM » ne veut plus dire « contrat actif » : un contrat envoyé ou signé a
 * aussi sa ligne de suivi. Un apporteur est CONNU ACTIF si le dernier message accusé a été émis
 * après la contresignature.
 */

import { prisma } from "@/lib/prisma";

export async function apporteursConnusActifs<
  T extends { apporteurId: string; emisLe: Date | null },
>(lignes: T[]): Promise<T[]> {
  if (lignes.length === 0) return [];
  const fiches = await prisma.apporteurReseau.findMany({
    where: { id: { in: lignes.map((l) => l.apporteurId) } },
    select: { id: true, signeParSocieteAt: true },
  });
  const signes = new Map(fiches.map((f) => [f.id, f.signeParSocieteAt]));
  return lignes.filter((l) => {
    const signeLe = signes.get(l.apporteurId);
    return !!signeLe && !!l.emisLe && l.emisLe.getTime() >= signeLe.getTime();
  });
}
