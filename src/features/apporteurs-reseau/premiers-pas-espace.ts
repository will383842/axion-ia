// « Premiers pas » dans l'espace en service (F-M10) : la période de CETTE personne et le lien du règlement.
// Aucun nombre de Journées, aucun montant, aucun délai restant : seulement deux dates. Ne lit que ses lignes.
import { prisma } from "@/lib/prisma";

import { lireReglementChallenge } from "./challenge-donnees";
import { periodePremiersPas } from "./challenge-premiers-pas";
import { jourParisDe } from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

export interface MesPremiersPas {
  id: string;
  titre: string;
  debutLe: string;
  finLe: string;
}

export async function lireMesPremiersPas(
  apporteurId: string,
  aujourdhui: string = jourParisDe(new Date()),
): Promise<MesPremiersPas[]> {
  if (!challengesPaliersActifs()) return [];
  const challenges = await prisma.challengeApporteur.findMany({
    where: { niveau: "demarrage", statut: "publie", publieAt: { not: null }, suspenduLe: null },
    orderBy: { debutLe: "asc" },
  });
  if (challenges.length === 0) return [];
  const moi = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { signeParSocieteAt: true },
  });
  if (!moi?.signeParSocieteAt) return [];
  const signeLe = jourParisDe(moi.signeParSocieteAt);
  const primes = await prisma.challengePrime.findMany({
    where: { apporteurId, challengeId: { in: challenges.map((c) => c.id) } },
  });
  const liste: MesPremiersPas[] = [];
  for (const c of challenges) {
    const prime = primes.find((p) => p.challengeId === c.id) ?? null;
    const f = periodePremiersPas(c, signeLe, prime);
    if (!f || f.finLe < aujourdhui) continue;
    // Même règle de lecture que la page du règlement : jamais un lien qui ne s'ouvre pas.
    if (!(await lireReglementChallenge(c.id, aujourdhui))) continue;
    liste.push({ id: c.id, titre: c.titre, debutLe: f.debutLe, finLe: f.finLe });
  }
  return liste;
}
