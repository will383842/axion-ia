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

import { lirePaliers, niveauDe, rangsVisesPar, type Palier } from "./challenge-paliers";
import {
  bornesDuMois,
  estPrimeCompriseLue,
  lirePrimeComprise,
  MOTIF_REFUS_RECOMPTE,
  seuilsVisesEcrits,
} from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import type { PrimeExpliquee } from "./releve-mensuel/types";

export const ACTIVITE_PRIME_CHALLENGE = "prime_challenge";
export const PREFIXE_PALIER_CHALLENGE = "challenge:";
export const LIBELLE_PRIME_PAR_DEFAUT = "Prime exceptionnelle";

export function estPrimeChallenge(c: { activite: string }): boolean {
  return c.activite === ACTIVITE_PRIME_CHALLENGE;
}

export const PALIER_COMMISSION_TEST = "TEST 1 €";

/** Prime décidée sur sa page ; la commission de test de 1 € porte la même activité, sans challenge. */
export function estPrimeADecider(c: { activite: string; palier: string | null }): boolean {
  return estPrimeChallenge(c) && c.palier !== PALIER_COMMISSION_TEST;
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
    select: { activite: true, palier: true },
  });
  return !!c && estPrimeADecider(c);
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

/** Copié de `resiliation.ts` (module trop lourd pour le worker ici) : la ligne d'avoir vise sa commission d'origine. */
const PREFIXE_AVOIR = "reprise-de:";

type LigneDePrime = { id?: string; activite: string; palier: string | null };

/** La commission de prime que cette ligne raconte : elle-même, ou celle que son avoir rend. */
function commissionRacontee(l: LigneDePrime): string | null {
  if (l.palier?.startsWith(PREFIXE_AVOIR)) return l.palier.slice(PREFIXE_AVOIR.length);
  return estPrimeChallenge(l) ? (l.id ?? null) : null;
}

/**
 * Prime du mois illisible : les seuls niveaux encore versés, comme au constat (aucun rang visé). Rangs visés
 * inconnus : `null`, rien de plus.
 */
export function niveauxSurs(
  reglement: string,
  publies: readonly Palier[],
): readonly Palier[] | null {
  const ecrits = seuilsVisesEcrits(reglement);
  const vises = ecrits ? rangsVisesPar(ecrits, publies) : null;
  return vises ? publies.filter((p) => !vises.includes(p.marche)) : null;
}

/** « de mars », « d'avril ». */
export const deMois = (mois: string): string => (/^[ao]/.test(mois) ? `d'${mois}` : `de ${mois}`);

/**
 * Les montants que la prime du mois comprise peut valoir : ceux des niveaux du challenge du mois publié (ou
 * archivé), qui couvre tout le mois et se paie au plus tard le jour écrit (même choix qu'au constat).
 */
async function montantsDuChallengeCompris(mois: string, jusquAu: string): Promise<Set<number>> {
  const bornes = bornesDuMois(mois);
  if (!bornes) return new Set();
  const jour = (d: Date) => d.toISOString().slice(0, 10);
  const lus = await prisma.challengeApporteur.findMany({
    where: { statut: { in: ["publie", "archive"] } },
    select: { id: true, niveau: true, debutLe: true, finLe: true, paiementJusquAu: true },
  });
  const ids = lus
    .filter(
      (c) =>
        niveauDe(c) === "mensuel" &&
        jour(c.debutLe) <= bornes.debutLe &&
        jour(c.finLe) >= bornes.finLe &&
        !!c.paiementJusquAu &&
        jour(c.paiementJusquAu) === jusquAu,
    )
    .map((c) => c.id);
  if (ids.length === 0) return new Set();
  const paliers = await prisma.challengePalier.findMany({
    where: { challengeId: { in: ids } },
    select: { montantHtCents: true },
  });
  return new Set(paliers.map((p) => p.montantHtCents));
}

export type CompriseEnregistree =
  /** Rang non visé, ou aucune prime du mois : la pièce s'écrit comme avant. */
  | { etat: "sans_objet" }
  /** Rang visé, mais la somme ne correspond à rien : la période seule. */
  | { etat: "inconnue" }
  | { etat: "lue"; mois: string; primeHtCents: number; publie: Palier };

/**
 * La prime du mois comprise, relue sur les SOMMES ENREGISTRÉES : le niveau publié de ce rang, moins tout ce
 * que le démarrage a compté jusqu'à la ligne comprise. Jamais un autre calcul.
 */
export async function primeCompriseEnregistree(
  reglement: string,
  publies: ReadonlyArray<Palier> | null | undefined,
  rang: number | null | undefined,
  comptesCents: number,
): Promise<CompriseEnregistree> {
  const lue = lirePrimeComprise(reglement);
  if (!estPrimeCompriseLue(lue) || !publies || rang == null) return { etat: "sans_objet" };
  const publie = publies.find((p) => p.marche === rang);
  if (!publie || !rangsVisesPar(lue.seuilsVises, publies)?.includes(rang))
    return { etat: "sans_objet" };
  const j = publie.montantHtCents - comptesCents;
  if (j === 0) return { etat: "sans_objet" };
  if (j < 0 || !(await montantsDuChallengeCompris(lue.mois, lue.jusquAu)).has(j))
    return { etat: "inconnue" };
  return { etat: "lue", mois: lue.mois, primeHtCents: j, publie };
}

/**
 * Lot 5-E3 : l'explication de chaque commission de prime (titre, période, palier payé), par identifiant de
 * ligne ; la ligne d'un avoir porte celle de la commission rendue. Lecture seule. Réglage des paliers
 * éteint : rien, sans aucune lecture. Challenge d'avant les niveaux (ni niveau ni version) : rien non plus,
 * sa pièce et son relevé restent ceux d'avant, réglage allumé compris.
 *
 * Tout se lit sur les COMMISSIONS, telles qu'elles étaient à la création de la ligne, jamais sur l'état du
 * versement : une ligne déjà écrite sur une pièce garde sa phrase quand le niveau baisse ou remonte ensuite.
 */
export async function explicationsDesPrimes(
  lignes: ReadonlyArray<LigneDePrime>,
): Promise<Map<string, PrimeExpliquee>> {
  if (!challengesPaliersActifs()) return new Map();
  const cibles = lignes.flatMap((l) => {
    const visee = commissionRacontee(l);
    return l.id && visee ? [{ ligne: l.id, visee, avoir: visee !== l.id }] : [];
  });
  if (cibles.length === 0) return new Map();
  const champs = {
    id: true,
    apporteurId: true,
    factureId: true,
    palier: true,
    montantCents: true,
    statut: true,
    creeAt: true,
    majAt: true,
  } as const;
  const visees = await prisma.commissionApporteur.findMany({
    where: { id: { in: cibles.map((c) => c.visee) }, activite: ACTIVITE_PRIME_CHALLENGE },
    select: champs,
  });
  const challenges = (
    await prisma.challengeApporteur.findMany({
      where: {
        id: {
          in: visees.flatMap((v) => challengeIdDuPalier(v.palier) ?? []),
        },
      },
      select: {
        id: true,
        titre: true,
        debutLe: true,
        finLe: true,
        seuil: true,
        primeHtCents: true,
        niveau: true,
        version: true,
        reglement: true,
      },
    })
  ).filter((c) => c.niveau !== null || c.version !== null);
  if (challenges.length === 0) return new Map();

  const apporteurs = [...new Set(visees.map((v) => v.apporteurId))];
  const [primes, soeurs, versements] = await Promise.all([
    prisma.challengePrime.findMany({
      where: {
        challengeId: { in: challenges.map((c) => c.id) },
        apporteurId: { in: apporteurs },
      },
      select: {
        id: true,
        challengeId: true,
        apporteurId: true,
        versionReglement: true,
        fenetreDebutLe: true,
        fenetreFinLe: true,
        palierRang: true,
      },
    }),
    prisma.commissionApporteur.findMany({
      where: {
        apporteurId: { in: apporteurs },
        activite: ACTIVITE_PRIME_CHALLENGE,
        palier: { in: challenges.map((c) => `${PREFIXE_PALIER_CHALLENGE}${c.id}`) },
      },
      select: champs,
    }),
    // Retiré ou non : la marche pour laquelle la ligne a été écrite.
    prisma.challengePrimeVersement.findMany({
      where: { commissionId: { in: visees.map((v) => v.id) } },
      select: { commissionId: true, palierRang: true },
    }),
  ]);
  // Le jour où une ligne a cessé de compter : son avoir s'il existe, sinon sa dernière mise à jour.
  const avoirs = new Map(
    (
      await prisma.commissionApporteur.findMany({
        where: { palier: { in: soeurs.map((s) => `${PREFIXE_AVOIR}${s.id}`) } },
        select: { palier: true, creeAt: true },
      })
    ).map((a) => [a.palier!.slice(PREFIXE_AVOIR.length), a.creeAt]),
  );
  const comptaitLe = (s: (typeof soeurs)[number], le: Date): boolean =>
    s.creeAt < le &&
    (!STATUTS_COMMISSION_ETEINTE.includes(s.statut) || (avoirs.get(s.id) ?? s.majAt) > le);

  const resultat = new Map<string, PrimeExpliquee>();
  for (const { ligne, visee, avoir } of cibles) {
    const c = visees.find((v) => v.id === visee);
    const challenge = c && challenges.find((x) => x.id === challengeIdDuPalier(c.palier));
    if (!c || !challenge) continue;
    // Plusieurs primes d'une même personne au même challenge (présentations) : seule la prime citée compte.
    const siennes = primes.filter(
      (p) => p.challengeId === challenge.id && p.apporteurId === c.apporteurId,
    );
    const prime =
      siennes.find((p) => p.id === c.factureId) ?? (siennes.length === 1 ? siennes[0] : null);
    if (!prime) continue;
    // La première somme d'une prime est rangée sous l'identifiant de la prime : rien avant elle.
    const avant =
      c.factureId === prime.id
        ? 0
        : soeurs
            .filter(
              (s) =>
                s.apporteurId === c.apporteurId && s.palier === c.palier && comptaitLe(s, c.creeAt),
            )
            .reduce((n, s) => n + (s.montantCents ?? 0), 0);
    // Un palier paie son total : la ligne et ce qui la précède désignent un seul palier, ou aucun.
    const paliers = (
      await lirePaliers([{ ...challenge, version: prime.versionReglement ?? challenge.version }])
    ).get(challenge.id);
    const deduit = paliers?.find((p) => p.montantHtCents === avant + (c.montantCents ?? 0)) ?? null;
    // Une somme plus ancienne, pas encore facturée, a pu baisser SUR PLACE depuis : le total retombe alors
    // parfois sur un autre niveau. En désaccord avec la marche de la ligne : ni niveau ni calcul.
    const marche = versements.find((v) => v.commissionId === c.id)?.palierRang ?? null;
    // Rang visé par la prime du mois : le niveau ne se devine plus d'après la somme.
    const comprise = await primeCompriseEnregistree(
      challenge.reglement ?? "",
      paliers,
      marche ?? (c.factureId === prime.id ? prime.palierRang : null),
      avant + (c.montantCents ?? 0),
    );
    const palier =
      comprise.etat === "lue"
        ? comprise.publie
        : comprise.etat === "sans_objet" && (marche === null || deduit?.marche === marche)
          ? deduit
          : null;
    resultat.set(ligne, {
      titre: challenge.titre,
      debutLe: (prime.fenetreDebutLe ?? challenge.debutLe).toISOString().slice(0, 10),
      finLe: (prime.fenetreFinLe ?? challenge.finLe).toISOString().slice(0, 10),
      seuil: palier?.seuil ?? null,
      montantPalierCents: palier?.montantHtCents ?? null,
      complement: avant > 0,
      dejaCompteCents: avant > 0 && palier ? avant : null,
      avoir,
      ...(comprise.etat === "lue"
        ? { compriseCents: comprise.primeHtCents, compriseMois: comprise.mois }
        : {}),
    });
  }
  return resultat;
}

const jourFr = (iso: string): string => iso.split("-").reverse().join("/");
/** « 2 000,00 € » : mêmes milliers que le reste du relevé et de la pièce. */
const eurosFr = (cents: number): string =>
  `${String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${String(cents % 100).padStart(2, "0")} €`;

/** Période, niveau et calcul d'une prime : la MÊME phrase sur le relevé et sur l'autofacture. */
export function precisionDePrime(p: PrimeExpliquee): string {
  const periode = `du ${jourFr(p.debutLe)} au ${jourFr(p.finLe)}`;
  if (p.seuil === null) return periode;
  const mot = p.seuil > 1 ? "Journées" : "Journée";
  const comprise =
    p.compriseCents !== undefined && p.compriseMois
      ? `, prime ${deMois(p.compriseMois)} comprise (${eurosFr(p.compriseCents)})`
      : "";
  const deja =
    p.dejaCompteCents !== null ? `, moins ${eurosFr(p.dejaCompteCents)} HT déjà comptés` : "";
  const calcul =
    (comprise || deja) && p.montantPalierCents !== null
      ? ` : ${eurosFr(p.montantPalierCents)} HT en tout${comprise}${deja}`
      : "";
  return `${periode}, niveau de ${p.seuil} ${mot}${calcul}`;
}

/**
 * Le titre à écrire sur l'autofacture pour CHAQUE commission de prime, par identifiant de commission (deux
 * sommes du même challenge sur la même pièce ont chacune leur palier). Absent : repli au libellé par défaut.
 * Paliers allumés, challenge à niveaux : le titre porte aussi la période, le niveau et le calcul (lot 5-E3).
 */
export async function titresDesPrimes(
  lignes: ReadonlyArray<LigneDePrime>,
): Promise<Map<string, string>> {
  const visees = lignes.flatMap((l) => {
    const challengeId = estPrimeChallenge(l) ? challengeIdDuPalier(l.palier) : null;
    return l.id && challengeId ? [{ id: l.id, challengeId }] : [];
  });
  if (visees.length === 0) return new Map();
  const lus = await prisma.challengeApporteur.findMany({
    where: { id: { in: [...new Set(visees.map((v) => v.challengeId))] } },
    select: { id: true, titre: true },
  });
  const explications = await explicationsDesPrimes(lignes);
  return new Map(
    visees.flatMap((v) => {
      const c = lus.find((x) => x.id === v.challengeId);
      const e = explications.get(v.id);
      if (!c) return [];
      return [[v.id, [c.titre.trim(), e ? precisionDePrime(e) : ""].filter(Boolean).join(", ")]];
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
