// La récompense en nature enregistrée pour UN apporteur (moitié espace du lot 5-G2). SERVEUR, lecture seule :
// ni choix, ni montant, ni calcul. Éteint (`APPORTEUR_CHALLENGES_NATURE_ENABLED`) : AUCUNE LECTURE.
import { challengesNatureActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-nature";
import { prisma } from "@/lib/prisma";

export interface RecompenseVue {
  libelle: string;
  /** Jour « AAAA-MM-JJ » de la remise ; nul tant que le lot n'est pas remis. */
  remiseLe: string | null;
}

/**
 * Par identifiant de challenge, les lots de CET apporteur : prime validée, lot non refusé (un lot refusé
 * rend la prime en argent). `null` : la lecture a échoué, on ne sait pas si un lot règle une prime.
 */
export async function lireRecompenses(
  apporteurId: string,
  challengeIds: readonly string[],
): Promise<ReadonlyMap<string, readonly RecompenseVue[]> | null> {
  const parChallenge = new Map<string, RecompenseVue[]>();
  if (!challengesNatureActifs() || challengeIds.length === 0) return parChallenge;
  try {
    const primes = await prisma.challengePrime.findMany({
      where: { apporteurId, challengeId: { in: [...challengeIds] }, statut: "validee" },
      select: { id: true, challengeId: true },
    });
    if (primes.length === 0) return parChallenge;
    const challengeDe = new Map(primes.map((p) => [p.id, p.challengeId]));
    const lots = await prisma.challengeRemiseLot.findMany({
      where: {
        primeId: { in: [...challengeDe.keys()] },
        statut: { in: ["lot_a_commander", "commande", "remis"] },
      },
      orderBy: { creeAt: "asc" },
      select: { primeId: true, libelle: true, statut: true, remisLe: true },
    });
    for (const l of lots) {
      const id = challengeDe.get(l.primeId);
      if (id === undefined) continue;
      const remiseLe =
        l.statut === "remis" && l.remisLe ? l.remisLe.toISOString().slice(0, 10) : null;
      parChallenge.set(id, [...(parChallenge.get(id) ?? []), { libelle: l.libelle, remiseLe }]);
    }
    return parChallenge;
  } catch {
    return null;
  }
}
