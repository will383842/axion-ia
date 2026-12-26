/**
 * Réseau d'apporteurs — la PRIME d'un challenge, vue par les lecteurs de `CommissionApporteur`
 * (chantier #2464, PR H). Module sans `server-only` : atteint par le WORKER.
 *
 * Une prime est une `CommissionApporteur` ordinaire pour l'argent (autofacture, relevé, DAS2) mais
 * elle ne porte AUCUNE commande : `factureId` y est l'identifiant de la prime (`ChallengePrime.id`,
 * sans clé étrangère), jamais celui d'une facture client. Tout lecteur qui suit `factureId` vers
 * une facture, un avoir, une présentation ou une part de parrainage doit donc l'ignorer.
 */

import type { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { tableAbsente } from "./reservation-presentation";

export const ACTIVITE_PRIME_CHALLENGE = "prime_challenge";
export const PREFIXE_PALIER_CHALLENGE = "challenge:";
export const LIBELLE_PRIME_PAR_DEFAUT = "Prime exceptionnelle";

export function estPrimeChallenge(c: { activite: string }): boolean {
  return c.activite === ACTIVITE_PRIME_CHALLENGE;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identifiant du challenge porté par le palier `challenge:<id>` ; `null` si le palier n'a pas cette forme. */
export function challengeIdDuPalier(palier: string | null | undefined): string | null {
  if (!palier || !palier.startsWith(PREFIXE_PALIER_CHALLENGE)) return null;
  const id = palier.slice(PREFIXE_PALIER_CHALLENGE.length);
  return UUID.test(id) ? id : null;
}

/** Désignation de la ligne d'autofacture ; le titre manquant ou vide donne le libellé par défaut. */
export function designationPrime(titre: string | null | undefined): string {
  const t = (titre ?? "").trim();
  return t
    ? `${LIBELLE_PRIME_PAR_DEFAUT} — ${t} (complément de commission)`
    : LIBELLE_PRIME_PAR_DEFAUT;
}

/** Les identifiants de FACTURES CLIENT de ces lignes : une prime n'en porte aucune (son `factureId` est celui de la prime). */
export function facturesClientDesLignes(
  lignes: ReadonlyArray<{ activite: string; factureId: string }>,
): string[] {
  return lignes.filter((l) => !estPrimeChallenge(l)).map((l) => l.factureId);
}

/** Titre de chaque challenge cité par le palier de ces lignes (`challenge:<id>`). Absent : repli au libellé par défaut. */
export async function titresDesPrimes(
  lignes: ReadonlyArray<{ activite: string; palier: string | null }>,
): Promise<Map<string, string>> {
  const ids = [
    ...new Set(
      lignes
        .filter(estPrimeChallenge)
        .map((l) => challengeIdDuPalier(l.palier))
        .filter((x): x is string => x !== null),
    ),
  ];
  if (ids.length === 0) return new Map();
  const lus = await prisma.challengeApporteur.findMany({
    where: { id: { in: ids } },
    select: { id: true, titre: true },
  });
  return new Map(lus.map((c) => [c.id, c.titre]));
}

/** Versements qui engagent de l'argent (un versement refusé ou repris ne compte plus). */
export const STATUTS_VERSEMENT_ENGAGE = ["validee", "a_reprendre"] as const;

/**
 * Ce qui est déjà engagé sur une prime, en centimes HT : sa commission, plus les compléments. On
 * verse toujours la différence avec le total du palier, jamais la somme des paliers.
 */
export async function dejaEngageCents(
  db: Pick<Prisma.TransactionClient, "commissionApporteur" | "challengePrimeVersement">,
  prime: { id: string; commissionId: string | null },
): Promise<number> {
  const commission = prime.commissionId
    ? await db.commissionApporteur.findUnique({ where: { id: prime.commissionId } })
    : null;
  const complements = await db.challengePrimeVersement.findMany({
    where: { primeId: prime.id, statut: { in: [...STATUTS_VERSEMENT_ENGAGE] } },
    select: { montantHtCents: true, commissionId: true },
  });
  return complements
    .filter((v) => v.commissionId !== prime.commissionId)
    .reduce((n, v) => n + v.montantHtCents, commission?.montantCents ?? 0);
}

/** Les commissions d'une prime : la première, puis celles de ses compléments encore engagés. */
export async function commissionsDeLaPrime(
  db: Pick<Prisma.TransactionClient, "challengePrimeVersement">,
  p: { id: string; commissionId: string | null },
): Promise<string[]> {
  let complements: Array<{ commissionId: string | null }> = [];
  try {
    complements = await db.challengePrimeVersement.findMany({
      where: { primeId: p.id, statut: { in: [...STATUTS_VERSEMENT_ENGAGE] } },
      select: { commissionId: true },
    });
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  return [...new Set([p.commissionId, ...complements.map((c) => c.commissionId)])].filter(
    (c): c is string => !!c,
  );
}
