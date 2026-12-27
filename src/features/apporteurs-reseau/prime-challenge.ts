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

import { MOTIF_REFUS_RECOMPTE } from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

export const ACTIVITE_PRIME_CHALLENGE = "prime_challenge";
export const PREFIXE_PALIER_CHALLENGE = "challenge:";
export const LIBELLE_PRIME_PAR_DEFAUT = "Prime exceptionnelle";

export function estPrimeChallenge(c: { activite: string }): boolean {
  return c.activite === ACTIVITE_PRIME_CHALLENGE;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MESSAGE_PRIME_SUR_SA_PAGE =
  "Une prime de challenge se décide depuis la page des primes du challenge.";
export const MESSAGE_PRIME_SUSPENSION =
  "Sur une prime de challenge, seul un super administrateur peut suspendre ou lever la suspension.";

/** La commission visée par un geste de la console est-elle une prime ? Lue en base, jamais crue du formulaire. */
export async function estCommissionDePrime(id: string): Promise<boolean> {
  const c = await prisma.commissionApporteur.findUnique({
    where: { id },
    select: { activite: true },
  });
  return !!c && estPrimeChallenge(c);
}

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

/** Commissions qui ne paient plus rien (annulée, retenue par un avoir, ligne de reprise). */
export const STATUTS_COMMISSION_ETEINTE: readonly string[] = ["annulee", "retenue", "reprise"];

/** Motif d'un complément remplacé ou retiré par le constat : lui seul peut être rouvert. */
export const MOTIF_COMPLEMENT_RETIRE = MOTIF_REFUS_RECOMPTE;

/** Motif posé par une demande d'effacement : plus aucun complément ne se crée seul ensuite. */
export const MOTIF_EFFACEMENT_RGPD = "effacement RGPD";

type BaseArgent = Pick<Prisma.TransactionClient, "commissionApporteur" | "challengePrimeVersement">;
type Commission = NonNullable<Awaited<ReturnType<BaseArgent["commissionApporteur"]["findUnique"]>>>;
export interface PrimeLue {
  id: string;
  commissionId: string | null;
  /** Nul : prime d'avant les paliers, elle n'a aucun versement. */
  palierRang?: number | null;
}

/** Faux : prime d'avant les paliers, réglage éteint. La table des versements n'est alors jamais lue. */
export function aDesVersements(prime: PrimeLue): boolean {
  return (prime.palierRang ?? null) !== null || challengesPaliersActifs();
}

/** Une somme promise par la prime : sa première commission, ou celle d'un complément. */
export interface LigneArgent {
  commission: Commission;
  versementId: string | null;
  palierRang: number | null;
  montantCents: number;
}

/**
 * TOUTES les commissions d'une prime : la première, puis celles de ses compléments engagés. Seule lecture
 * permise à tout geste qui gèle, garde ou reprend l'argent d'une prime : en oublier une la laisserait partir.
 */
export async function commissionsDeLaPrime(
  db: BaseArgent,
  prime: PrimeLue,
): Promise<LigneArgent[]> {
  const versements = aDesVersements(prime)
    ? await db.challengePrimeVersement.findMany({
        where: { primeId: prime.id, statut: { in: [...STATUTS_VERSEMENT_ENGAGE] } },
        select: { id: true, palierRang: true, montantHtCents: true, commissionId: true },
      })
    : [];
  const lignes: LigneArgent[] = [];
  if (prime.commissionId) {
    const commission = await db.commissionApporteur.findUnique({
      where: { id: prime.commissionId },
    });
    const v = versements.find((x) => x.commissionId === prime.commissionId);
    if (commission)
      lignes.push({
        commission,
        versementId: v?.id ?? null,
        palierRang: v?.palierRang ?? null,
        montantCents: commission.montantCents ?? 0,
      });
  }
  for (const v of [...versements].sort((a, b) => a.palierRang - b.palierRang)) {
    if (!v.commissionId || v.commissionId === prime.commissionId) continue;
    const commission = await db.commissionApporteur.findUnique({ where: { id: v.commissionId } });
    if (!commission) throw new Error("prime : commission d'un complément introuvable");
    lignes.push({
      commission,
      versementId: v.id,
      palierRang: v.palierRang,
      montantCents: v.montantHtCents,
    });
  }
  return lignes;
}

/**
 * Un complément dont la commission a été annulée ou retenue à la main n'engage plus rien : son versement
 * passe à « reprise ». Sous le verrou de la prime, avant tout calcul (la base additionne les versements).
 */
export async function rangerVersementsAnnules(db: BaseArgent, prime: PrimeLue): Promise<void> {
  for (const l of await commissionsDeLaPrime(db, prime)) {
    if (!l.versementId || l.commission.id === prime.commissionId) continue;
    if (STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut))
      await db.challengePrimeVersement.updateMany({
        where: { id: l.versementId, statut: { in: [...STATUTS_VERSEMENT_ENGAGE] } },
        data: { statut: "reprise" },
      });
  }
}

/** Les versements d'une prime suivent son état (validée, à reprendre) ; aucun avant les paliers. */
export async function suivreEtatDesVersements(
  db: BaseArgent,
  prime: PrimeLue,
  de: "validee" | "a_reprendre",
  vers: "validee" | "a_reprendre",
  seulement?: readonly string[],
): Promise<void> {
  if (!aDesVersements(prime)) return;
  await db.challengePrimeVersement.updateMany({
    where: {
      primeId: prime.id,
      statut: de,
      ...(seulement ? { id: { in: [...seulement] } } : {}),
    },
    data: { statut: vers },
  });
}

/** Retire les compléments encore à valider (jamais par-dessus la décision d'une personne). */
export async function retirerComplements(
  db: BaseArgent,
  prime: PrimeLue,
  maintenant: Date,
  saufRang: number | null = null,
): Promise<void> {
  if (!aDesVersements(prime)) return;
  await db.challengePrimeVersement.updateMany({
    where: {
      primeId: prime.id,
      statut: "a_valider",
      ...(saufRang === null ? {} : { palierRang: { not: saufRang } }),
    },
    data: { statut: "refusee", motif: MOTIF_COMPLEMENT_RETIRE, decideeAt: maintenant },
  });
}

/**
 * Ce qui est déjà engagé sur une prime, en centimes HT : sa commission, plus les compléments dont la
 * commission vit encore. On verse toujours la différence avec le total du palier, jamais la somme.
 */
export async function dejaEngageCents(db: BaseArgent, prime: PrimeLue): Promise<number> {
  return (await commissionsDeLaPrime(db, prime))
    .filter(
      (l) =>
        l.commission.id === prime.commissionId ||
        !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut),
    )
    .reduce((n, l) => n + l.montantCents, 0);
}
