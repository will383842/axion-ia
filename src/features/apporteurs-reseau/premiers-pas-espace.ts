// « Premiers pas » dans l'espace en service (F-M10) : la période de CETTE personne et le lien du règlement.
// Aucun nombre de Journées, aucun montant, aucun délai restant : seulement deux dates. Ne lit que ses lignes.
// Suspendu ou fini : toujours montré, et dit.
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
  /** Jour de Paris de la suspension ; absent : pas suspendu. */
  suspenduLe?: string;
  /** La période de la personne est passée. */
  fini?: true;
}

/** Jours après sa fin pendant lesquels la période reste dite (comme le nouvel espace ; aucun droit). */
const JOURS_APRES_LA_FIN = 120;

const joursAvant = (jour: string, nb: number): string => {
  const d = new Date(`${jour}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - nb);
  return d.toISOString().slice(0, 10);
};

export async function lireMesPremiersPas(
  apporteurId: string,
  aujourdhui: string = jourParisDe(new Date()),
): Promise<MesPremiersPas[]> {
  if (!challengesPaliersActifs()) return [];
  const challenges = await prisma.challengeApporteur.findMany({
    where: { niveau: "demarrage", statut: "publie", publieAt: { not: null } },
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
    if (!f || f.finLe < joursAvant(aujourdhui, JOURS_APRES_LA_FIN)) continue;
    // Même règle de lecture que la page du règlement : jamais un lien qui ne s'ouvre pas.
    if (!(await lireReglementChallenge(c.id, aujourdhui))) continue;
    liste.push({
      id: c.id,
      titre: c.titre,
      debutLe: f.debutLe,
      finLe: f.finLe,
      ...(c.suspenduLe ? { suspenduLe: jourParisDe(c.suspenduLe) } : {}),
      ...(f.finLe < aujourdhui ? { fini: true as const } : {}),
    });
  }
  return liste;
}
