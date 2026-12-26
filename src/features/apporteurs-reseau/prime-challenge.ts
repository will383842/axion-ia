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

import { lirePaliers } from "./challenge-paliers";
import { MOTIF_REFUS_RECOMPTE } from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import type { PrimeExpliquee } from "./releve-mensuel/types";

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

/**
 * Lot 5-E3 : l'explication de chaque commission de prime (titre, période, palier payé), par identifiant de
 * commission. Lecture seule. Réglage des paliers éteint : rien, sans aucune lecture.
 */
export async function explicationsDesPrimes(
  lignes: ReadonlyArray<{ id?: string; activite: string; palier: string | null }>,
): Promise<Map<string, PrimeExpliquee>> {
  if (!challengesPaliersActifs()) return new Map();
  const ids = lignes.filter(estPrimeChallenge).flatMap((l) => (l.id ? [l.id] : []));
  if (ids.length === 0) return new Map();
  const miens = await prisma.challengePrimeVersement.findMany({
    where: { commissionId: { in: ids } },
    select: { primeId: true, palierRang: true, montantHtCents: true, commissionId: true },
  });
  const primes = await prisma.challengePrime.findMany({
    where: { OR: [{ commissionId: { in: ids } }, { id: { in: miens.map((v) => v.primeId) } }] },
    select: {
      id: true,
      challengeId: true,
      commissionId: true,
      versionReglement: true,
      fenetreDebutLe: true,
      fenetreFinLe: true,
    },
  });
  if (primes.length === 0) return new Map();
  const challenges = await prisma.challengeApporteur.findMany({
    where: { id: { in: primes.map((p) => p.challengeId) } },
    select: {
      id: true,
      titre: true,
      debutLe: true,
      finLe: true,
      seuil: true,
      primeHtCents: true,
      niveau: true,
    },
  });
  const versements = await prisma.challengePrimeVersement.findMany({
    where: {
      primeId: { in: primes.map((p) => p.id) },
      statut: { in: [...STATUTS_VERSEMENT_ENGAGE] },
    },
    select: { primeId: true, palierRang: true, montantHtCents: true },
  });

  const resultat = new Map<string, PrimeExpliquee>();
  for (const id of ids) {
    const versement = miens.find((v) => v.commissionId === id);
    const prime = primes.find((p) =>
      versement ? p.id === versement.primeId : p.commissionId === id,
    );
    const challenge = prime && challenges.find((c) => c.id === prime.challengeId);
    if (!prime || !challenge) continue;
    // La version du règlement que la prime a retenue : un palier changé depuis ne la réécrit pas.
    const paliers = versement
      ? (await lirePaliers([{ ...challenge, version: prime.versionReglement }])).get(challenge.id)
      : null;
    const palier = paliers?.find((p) => p.marche === versement?.palierRang) ?? null;
    const complement = !!versement && prime.commissionId !== id;
    const avant = complement
      ? versements
          .filter((v) => v.primeId === prime.id && v.palierRang < versement.palierRang)
          .reduce((n, v) => n + v.montantHtCents, 0)
      : 0;
    resultat.set(id, {
      titre: challenge.titre,
      debutLe: (prime.fenetreDebutLe ?? challenge.debutLe).toISOString().slice(0, 10),
      finLe: (prime.fenetreFinLe ?? challenge.finLe).toISOString().slice(0, 10),
      seuil: palier?.seuil ?? null,
      montantPalierCents: palier?.montantHtCents ?? null,
      complement,
      dejaCompteCents:
        complement && palier && avant + versement.montantHtCents === palier.montantHtCents
          ? avant
          : null,
    });
  }
  return resultat;
}

/**
 * La précision ajoutée au titre sur l'autofacture. Plusieurs lignes du même challenge sur la même pièce
 * partagent la désignation : elle cite alors tous leurs paliers, le montant de chaque ligne les distingue.
 */
function precisionDePrime(explications: readonly PrimeExpliquee[]): string {
  const [premiere] = explications;
  if (!premiere) return "";
  const jour = (iso: string) => iso.split("-").reverse().join("/");
  const periode = `du ${jour(premiere.debutLe)} au ${jour(premiere.finLe)}`;
  const seuils = [
    ...new Set(explications.flatMap((e) => (e.seuil === null ? [] : [e.seuil]))),
  ].sort((a, b) => a - b);
  if (seuils.length === 0) return periode;
  const palier =
    seuils.length > 1
      ? `paliers de ${seuils.join(" et ")} Journées comptées`
      : `palier de ${seuils[0]} ${seuils[0]! > 1 ? "Journées comptées" : "Journée comptée"}`;
  return `${periode}, ${palier}`;
}

/**
 * Titre de chaque challenge cité par le palier de ces lignes (`challenge:<id>`). Absent : repli au libellé
 * par défaut. Paliers allumés : le titre porte aussi la période et le palier (lot 5-E3).
 */
export async function titresDesPrimes(
  lignes: ReadonlyArray<{ id?: string; activite: string; palier: string | null }>,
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
  const explications = await explicationsDesPrimes(lignes);
  return new Map(
    lus.map((c) => {
      const precision = precisionDePrime(
        lignes
          .filter((l) => challengeIdDuPalier(l.palier) === c.id)
          .flatMap((l) => {
            const e = l.id ? explications.get(l.id) : undefined;
            return e ? [e] : [];
          }),
      );
      return [c.id, [c.titre.trim(), precision].filter(Boolean).join(", ")];
    }),
  );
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
