/**
 * Les compléments à valider (niveau plus haut d'une prime DÉJÀ validée) : une ligne par prime, comme
 * la page des primes, qui n'en propose qu'un. La MÊME lecture sert « À traiter », la page du
 * challenge et le versement du mois. Paliers éteints : la page ne les montre pas, rien n'est compté.
 */
import { prisma } from "@/lib/prisma";

import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

export async function lireComplementsAValider(
  challengeId?: string,
): Promise<Array<{ creeAt: Date }>> {
  if (!challengesPaliersActifs()) return [];
  const versements = await prisma.challengePrimeVersement.findMany({
    where: { statut: "a_valider" },
    orderBy: { creeAt: "asc" },
    select: { primeId: true, creeAt: true },
  });
  if (versements.length === 0) return [];
  const validees = await prisma.challengePrime.findMany({
    where: {
      id: { in: versements.map((v) => v.primeId) },
      statut: "validee",
      ...(challengeId ? { challengeId } : {}),
    },
    select: { id: true },
  });
  const restent = new Set(validees.map((p) => p.id));
  // Une ligne par prime : la plus ancienne l'emporte.
  const vues = new Set<string>();
  return versements.flatMap((v) => {
    if (!restent.has(v.primeId) || vues.has(v.primeId)) return [];
    vues.add(v.primeId);
    return [{ creeAt: v.creeAt }];
  });
}
