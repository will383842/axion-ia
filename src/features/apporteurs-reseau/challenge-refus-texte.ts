/**
 * Ce que la publication refuse du texte, des montants et de la période. Partagé entre la publication
 * (`challenge-donnees`) et la programmation, qui le dit avant de demander un accord. Module sans
 * `server-only` (worker).
 */
import type { Prisma } from "../../../prisma/generated/client";

import type { CodeErreur } from "./challenge-messages";
import { chargerReferences } from "./challenge-periode-personne";
import { niveauDe, type Palier } from "./challenge-paliers";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { refusDuReserve } from "./challenge-regles-propres";
import {
  PRODUITS_CHALLENGE,
  clauseNonLue,
  jourParisDe,
  lireConditionDePrix,
  periodesSeChevauchent,
  prixCiteSansEtreLu,
  primeAbsenteDuReglement,
} from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

type LigneLisible = {
  statut: string;
  publieAt: Date | null;
  archiveAt: Date | null;
  debutLe: Date;
};

/**
 * Un règlement est lisible s'il est publié, ou archivé APRÈS son début : un archivé sans date
 * d'archivage, ou arrêté avant son début, n'a jamais été en vigueur et n'est jamais lisible.
 */
export function estLisible(c: LigneLisible): boolean {
  if (c.publieAt === null) return false;
  if (c.statut === "publie") return true;
  if (c.statut !== "archive" || c.archiveAt === null) return false;
  return jourParisDe(c.archiveAt) >= enJour(c.debutLe);
}

type LigneTexte = {
  produit: string;
  produitsEligibles: unknown;
  reglement: string;
  debutLe: Date;
  finLe: Date;
  niveau: string | null;
};

// Une formation ne se publie pas : aucun règlement n'écrit encore son attente, son prix minimum ni
// son poids, et le constat ne sait pas la compter. Liste illisible ou vide : refus aussi.
export function refusDesProduits(c: LigneTexte): CodeErreur | null {
  const produits: unknown = c.produitsEligibles ?? [c.produit];
  const journee = (p: unknown) => (PRODUITS_CHALLENGE as readonly unknown[]).includes(p);
  return journee(c.produit) &&
    Array.isArray(produits) &&
    produits.length > 0 &&
    produits.every(journee)
    ? null
    : "formation";
}

/** Prix et clauses : un règlement publié ne se modifie plus. Ne porte que sur un brouillon. */
export function refusDesClauses(c: LigneTexte, paliers: readonly Palier[]): CodeErreur | null {
  const primes = paliers.map((p) => p.montantHtCents);
  if (prixCiteSansEtreLu(c.reglement, primes))
    return primeAbsenteDuReglement(c.reglement, primes) ? "montant_prime" : "prix_non_lu";
  const prix = lireConditionDePrix(c.reglement);
  if (prix.etat === "minimum" && prixMinimumJourneeCents() !== prix.cents)
    return "prix_minimum_non_regle";
  const clause = clauseNonLue(c.reglement);
  if (!clause) return null;
  return clause === "rapport"
    ? "rapport_non_lu"
    : clause === "origine"
      ? "origine_non_lue"
      : "auto_achat_non_lu";
}

/** Réservé : la case et le règlement concordent avec « Premiers pas ». La référence se lit en base. */
export async function refusDeLaReservation(
  db: Pick<Prisma.TransactionClient, "challengeApporteur">,
  c: { niveau: string | null; reglement: string; reserveApresId: string | null },
): Promise<CodeErreur | null> {
  const [lu] = await chargerReferences(
    [{ ...c, reserveApresId: c.reserveApresId ?? null }],
    db as never,
  );
  return refusDuReserve(lu!, lu!.reserveApres);
}

/**
 * Non-cumul, niveau par niveau : toute prime de challenge en vigueur sur la période compte, quel que soit
 * le produit ; un archivé arrêté avant son début n'a jamais été en vigueur (ignoré).
 */
export async function chevaucheUnAutre(
  db: Pick<Prisma.TransactionClient, "challengeApporteur">,
  c: LigneTexte,
): Promise<boolean> {
  const moi = { debutLe: enJour(c.debutLe), finLe: enJour(c.finLe) };
  const memes = await db.challengeApporteur.findMany({
    where: { statut: { in: ["publie", "archive"] }, publieAt: { not: null } },
    select: {
      statut: true,
      publieAt: true,
      archiveAt: true,
      debutLe: true,
      finLe: true,
      niveau: true,
    },
  });
  const parNiveau = challengesPaliersActifs();
  return memes
    .filter((m) => estLisible(m) && (!parNiveau || niveauDe(m) === niveauDe(c)))
    .some((m) =>
      periodesSeChevauchent(moi, { debutLe: enJour(m.debutLe), finLe: enJour(m.finLe) }),
    );
}

/**
 * Ce que la publication refusera du texte, des montants et de la période : partagé avec la programmation,
 * qui le dit avant de demander un accord.
 */
export async function refusDuTexteEtDeLaPeriode(
  db: Pick<Prisma.TransactionClient, "challengeApporteur">,
  c: LigneTexte,
  paliers: readonly Palier[],
): Promise<CodeErreur | null> {
  return (
    refusDesProduits(c) ??
    refusDesClauses(c, paliers) ??
    ((await chevaucheUnAutre(db, c)) ? "chevauche" : null)
  );
}
