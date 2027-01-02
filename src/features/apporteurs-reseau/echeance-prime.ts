// Réseau d'apporteurs — la date de virement PROMISE par le règlement d'une prime de challenge.
//
// Une prime n'a pas de facture client : sans ce module, son échéance ne partait que de l'émission,
// et la facture pouvait imprimer une date plus tardive que celle du règlement. La date promise est
// lue dans le règlement FIGÉ du challenge (aucun délai ni date en dur ici). Elle est rendue sous
// la forme qu'attend `echeancePaiement` (un « départ » du délai de 30 jours), pour que facture,
// e-mail, console, espace et relevé gardent UNE seule formule :
// échéance = la plus proche de (émission + 30 jours, date promise), jamais avant l'émission.
//
// ⚠️ Atteint par le WORKER (tsx hors Next) : aucun `server-only`.

import { prisma } from "@/lib/prisma";

import { ajouterJours } from "@/lib/jours-ouvres";

import { ECHEANCE_JOURS, jourParis } from "./autofacture-donnees";
import type { PreuveJournee } from "./challenge-constat";
import { etatDesJournees } from "./challenge-controle-comptage";
import { naitAuFranchissement } from "./challenge-carte-annee";
import {
  attenteApresRapport,
  estPrimeCompriseLue,
  lirePrimeComprise,
  validableAPartirDe,
} from "./challenge-regles";
import { rangsVisesPar } from "./challenge-paliers";
import { paiementIntegralLe, paiementsIntegrauxParFacture } from "./paiement-integral";
import {
  ACTIVITE_PRIME_CHALLENGE,
  estPrimeChallenge,
  facturesClientDesLignes,
  STATUTS_VERSEMENT_ENGAGE,
} from "./prime-challenge";
import { dateLimite } from "./versement-mensuel-regles";

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const DELAI =
  /au plus tard (\d{1,3}) jours après le paiement (?:intégral|en entier) de (?:la|cette) [^.,]*Journée/i;
const DATE_FIXE = new RegExp(
  `(?:versée?|virée?) au plus tard le (\\d{1,2})(?:er)? (${MOIS.join("|")}) (\\d{4})`,
  "i",
);
const DIX_DU_MOIS_SUIVANT =
  /au plus tard le 10 du mois qui suit le paiement (?:intégral|en entier) de (?:la|cette) [^.,]*Journée/i;
/** « … ou, si elle est plus tardive, la fin de la vérification … » et « ou, si la vérification … finit après … ». */
const OU_FIN_DE_VERIFICATION =
  /ou, si (?:elle est plus tardive, la fin de la vérification|la vérification du dernier rapport)/i;
/** « … ou 65 jours après la remise du dernier rapport … », ou « … du dernier des deux rapports … ». */
const OU_JOURS_APRES_RAPPORT =
  /, ou (\d{1,3}) jours après la remise du dernier (?:des deux rapports|rapport)/i;
/** Un niveau atteint avant la publication : c'est elle qui fait partir le délai. */
const DEPUIS_LA_PUBLICATION = /pour un niveau atteint avant la publication de ce règlement/i;
const ORDRE_DE_PAIEMENT = /se comptent dans l['’]ordre où elles sont payées/i;

export interface PreuveDePrime {
  journees?: number;
  jourFacture?: string;
  numero?: string;
  payeeIntegralementLe?: string | null;
  /** Jour du dernier rapport, inscrit à la validation quand ils sont tous remis. */
  rapportRemisLe?: string;
  /** Jour du rapport de chaque Journée, inscrit à la validation ; `null` : pas encore vérifiable. */
  rapportsRemisLe?: Array<string | null>;
}

const midi = (a: number, m: number, j: number): Date => new Date(Date.UTC(a, m - 1, j, 12));
const jourEnDate = (jour: string, plus = 0): Date => {
  const [a, m, j] = jour.split("-").map(Number);
  return midi(a!, m!, j! + plus);
};

const payeLe = (p: PreuveDePrime): string => p.payeeIntegralementLe ?? "9";

/** L'ordre des paiements : le même jour, la date rendue est la même. */
const parPaiement = (preuves: readonly PreuveDePrime[]): PreuveDePrime[] =>
  [...preuves].sort((a, b) => payeLe(a).localeCompare(payeLe(b)));

/**
 * L'ordre des factures : leur jour, puis leur NUMÉRO. Les preuves sont enregistrées par jour puis par
 * identifiant tiré au hasard : deux factures du même jour y sont dans un ordre qui ne dit rien.
 * Une preuve sans jour de facture (essais) : l'ordre reçu.
 */
function parFacture(preuves: readonly PreuveDePrime[]): readonly PreuveDePrime[] {
  if (preuves.some((p) => !p.jourFacture)) return preuves;
  return [...preuves].sort(
    (a, b) =>
      a.jourFacture!.localeCompare(b.jourFacture!) ||
      (a.numero ?? "").localeCompare(b.numero ?? "", "fr", { numeric: true }) ||
      payeLe(a).localeCompare(payeLe(b)),
  );
}

/** Le jour de paiement de la Journée qui atteint le seuil dans cet ordre ; `null` s'il manque. */
function jourDuSeuil(preuves: readonly PreuveDePrime[], seuil: number): string | null {
  let total = 0;
  for (const p of preuves) {
    total += p.journees ?? 0;
    if (total >= seuil) return p.payeeIntegralementLe ?? null;
  }
  return null;
}

/** Le règlement sans ses exemples : une date donnée en exemple n'est jamais une promesse. */
function sansExemples(reglement: string): string {
  return reglement
    .split(/\n+/)
    .filter((l) => !/^[^\p{L}]*(?:par )?exemple\b/iu.test(l))
    .join(" ")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?»])\s+(?=[\p{Lu}«(])/u)
    .filter((phrase) => !/\bexemple\b/i.test(phrase))
    .join(" ");
}

/** Ce que les preuves ne disent pas. Absent : la PREMIÈRE date du règlement, jamais plus tard que la promesse. */
export interface FaitsDePromesse {
  /** Le jour où assez de Journées sont vérifiées pour ce niveau. */
  verifieLe?: string | null;
  publieLe?: string | null;
}

const plusTard = (a: string, b: string | null | undefined): string => (b && b > a ? b : a);

/**
 * La date de virement promise (midi UTC du jour), ou `null` si le règlement ou les preuves ne la
 * disent pas. La fin de la vérification et la publication ne la repoussent que si le règlement l'écrit
 * ET qu'on les connaît.
 */
export function datePromise(
  reglement: string,
  preuves: readonly PreuveDePrime[],
  seuil: number,
  faits: FaitsDePromesse = {},
): Date | null {
  const texte = sansExemples(reglement);
  const verifieLe = faits.verifieLe ?? null;
  const publieLe = DEPUIS_LA_PUBLICATION.test(texte) ? faits.publieLe : null;
  const attente = attenteApresRapport(reglement);
  const apresRapport = OU_JOURS_APRES_RAPPORT.exec(texte);
  /** « N jours après la remise » : la vérification finit à la remise + l'attente. */
  const finRapport =
    apresRapport && attente !== null && verifieLe
      ? ajouterJours(verifieLe, Number(apresRapport[1]) - attente)
      : null;
  const delai = DELAI.exec(texte);
  const dix = delai ? null : DIX_DU_MOIS_SUIVANT.exec(texte);
  if (delai || dix) {
    // « La dixième Journée » : la dixième payée, ou la dixième facturée. Le règlement qui ne choisit pas
    // se lit dans les deux sens : on retient la date la plus proche.
    const payees = parPaiement(preuves);
    const ordres = ORDRE_DE_PAIEMENT.test(texte) ? [payees] : [payees, parFacture(preuves)];
    const jours = ordres.map((o) => jourDuSeuil(o, seuil));
    if (jours.some((j) => j === null)) return null;
    const premier = plusTard((jours as string[]).sort()[0]!, publieLe);
    if (delai) return jourEnDate(plusTard(ajouterJours(premier, Number(delai[1])), finRapport));
    const depart = plusTard(premier, OU_FIN_DE_VERIFICATION.test(texte) ? verifieLe : null);
    return jourEnDate(dateLimite(depart.slice(0, 7)).jour);
  }
  const fixe = DATE_FIXE.exec(texte);
  if (!fixe) return null;
  const ecrite = midi(Number(fixe[3]), MOIS.indexOf(fixe[2]!.toLowerCase()) + 1, Number(fixe[1]));
  const repoussee =
    finRapport ??
    (verifieLe && OU_FIN_DE_VERIFICATION.test(texte)
      ? dateLimite(verifieLe.slice(0, 7)).jour
      : null);
  return jourEnDate(plusTard(ecrite.toISOString().slice(0, 10), repoussee));
}

/**
 * Pour chaque seuil, le premier jour où assez de Journées sont payées ET vérifiées ; `null` : pas encore, ou
 * illisible (les dates restent alors les plus proches). Le rapport inscrit à la validation prime sur les
 * dossiers du jour : une demande ou une correction plus tardive ne change pas la date d'une facture émise.
 */
export async function verifieesAuSeuil(
  reglement: string,
  preuves: readonly PreuveDePrime[],
  seuils: readonly number[],
): Promise<Array<string | null>> {
  const attente = attenteApresRapport(reglement);
  if (attente === null) return seuils.map(() => null);
  // Une preuve sans facture lisible (saisie ancienne) : rien n'est repoussé.
  const UUID = /^[0-9a-f-]{36}$/i;
  const lisibles = preuves.every((p) => UUID.test((p as { factureId?: string }).factureId ?? ""));
  if (!lisibles || preuves.length === 0) return seuils.map(() => null);
  const inscrits = (p: PreuveDePrime): Array<string | null> | null =>
    p.rapportsRemisLe ??
    (p.rapportRemisLe
      ? Array.from({ length: p.journees ?? 0 }, () => p.rapportRemisLe ?? null)
      : null);
  const etats = preuves.every(inscrits)
    ? []
    : await etatDesJournees({ reglement, preuves: preuves as unknown as PreuveJournee[] });
  // Une date par Journée : celles d'une même commande ne s'attendent pas.
  const pretes = preuves
    .flatMap((p, i) => {
      const payee = p.payeeIntegralementLe;
      const rapports = payee ? inscrits(p) : null;
      return rapports
        ? rapports.map((r) => r && validableAPartirDe(payee!, r, attente))
        : (etats[i] ?? []).map((x) => x.pretLe);
    })
    .filter((le): le is string => !!le)
    .sort();
  return seuils.map((s) => pretes[Math.max(s, 1) - 1] ?? null);
}

/** Le règlement comprend-il la prime d'un mois ? Sinon, aucune lecture de plus. */
export const comprendUnePrime = (reglement: string): boolean =>
  estPrimeCompriseLue(lirePrimeComprise(reglement));

/** Un niveau publié, dans la version du règlement qui fonde la ligne. */
export interface NiveauPublie {
  rang: number;
  seuilJournees: number;
  montantHtCents: number;
}

/** Ce qu'un complément paie : son montant, et ce qui était engagé avant lui. */
export interface LignePayee {
  rang: number;
  avantCents: number;
  montantCents: number;
}

/**
 * Quand le règlement comprend la prime d'un mois : les seuils dont la ligne prend la date (sans les niveaux
 * visés INUTILES, que la prime du mois couvrait déjà) et ceux qui sont visés. `null` : règle ordinaire.
 */
function seuilsAvecPrimeComprise(
  reglement: string,
  seuils: readonly number[],
  niveaux: readonly NiveauPublie[],
  ligne: LignePayee | null,
): { retenus: readonly number[]; vises: ReadonlySet<number> } | null {
  const lue = lirePrimeComprise(reglement);
  if (!estPrimeCompriseLue(lue)) return null;
  const publies = niveaux.map((n) => ({ marche: n.rang, seuil: n.seuilJournees }));
  const rangsVises = rangsVisesPar(lue.seuilsVises, publies);
  if (!rangsVises) return null;
  const vises = new Set(
    niveaux.filter((n) => rangsVises.includes(n.rang)).map((n) => n.seuilJournees),
  );
  const paye = niveaux.find((n) => n.rang === ligne?.rang);
  if (!ligne || !paye) return { retenus: seuils, vises };
  // Ce que la prime du mois a retiré au niveau payé, d'après les sommes enregistrées.
  const retire = paye.montantHtCents - ligne.avantCents - ligne.montantCents;
  const retenus = seuils.filter((s) => {
    const n = niveaux.find((x) => x.seuilJournees === s);
    return (
      !n || !vises.has(s) || n.rang >= ligne.rang || n.montantHtCents - retire > ligne.avantCents
    );
  });
  return { retenus, vises };
}

/**
 * Les dates promises d'UNE ligne, une par niveau qu'elle paie, la plus proche en premier. La seule règle de
 * ce choix, lue par l'échéance des autofactures et par la facture reçue. Un niveau visé par la prime comprise
 * n'est jamais promis avant le 10 du mois qui suit la fin de l'attente.
 */
export async function datesPromisesDeLaLigne(o: {
  reglement: string;
  apporteurId: string;
  preuves: readonly PreuveDePrime[];
  /** Les seuils des niveaux que la ligne paie. */
  seuils: readonly number[];
  /** Tous les niveaux publiés de la version (lus seulement si le règlement comprend une prime). */
  niveaux: readonly NiveauPublie[];
  ligne: LignePayee | null;
  /** Première validation : le rang payé d'emblée, s'il est connu. */
  rangPremier?: number | null;
  verifiees: ReadonlyArray<string | null>;
  publieLe: string | null;
}): Promise<string[]> {
  const comprise = seuilsAvecPrimeComprise(o.reglement, o.seuils, o.niveaux, o.ligne);
  const retenus = comprise?.retenus ?? o.seuils;
  // Validée d'emblée à un niveau visé : la ligne entière attend comme lui.
  const premier = o.niveaux.find((n) => n.rang === o.rangPremier);
  const toutVise = !o.ligne && !!premier && !!comprise?.vises.has(premier.seuilJournees);
  const vise = (seuil: number): boolean => toutVise || !!comprise?.vises.has(seuil);
  let auPlusTot: string | null = null;
  if (comprise && retenus.some(vise)) {
    // Chargé à l'appel : ce module est lu par des modules que le constat lit aussi.
    const { finAttenteDeLaPersonne } = await import("./challenge-prime-comprise");
    const fin = await finAttenteDeLaPersonne(o.reglement, o.apporteurId);
    if (fin) auPlusTot = dateLimite(fin.slice(0, 7)).jour;
  }
  return retenus
    .flatMap((seuil) => {
      const calculee = datePromise(o.reglement, o.preuves, seuil, {
        verifieLe: o.verifiees[o.seuils.indexOf(seuil)] ?? null,
        publieLe: o.publieLe,
      })
        ?.toISOString()
        .slice(0, 10);
      if (!calculee) return [];
      return [vise(seuil) ? plusTard(calculee, auPlusTot) : calculee];
    })
    .sort();
}

export interface LigneAEcheance {
  activite: string;
  factureId: string;
  autofactureEmiseAt?: Date | null;
  majAt?: Date | null;
}

export interface EcheancePrime {
  /** `factureId` de la commission : la prime, ou son versement complémentaire. */
  id: string;
  /** `null` : illisible dans le règlement ou les preuves (le délai légal s'applique seul). */
  promise: Date | null;
  /** La date promise était déjà passée le jour de l'émission. */
  depassee: boolean;
  /** À donner à `echeancePaiement` comme paiement intégral ; `null` sans date promise. */
  depart: Date | null;
  /** Paiement de la Journée qui atteint le seuil, s'il est connu. */
  seuilPayeLe: Date | null;
  /**
   * Le jour où la DERNIÈRE condition est remplie : paiement, vérification, publication ou, pour un challenge à
   * date unique, fin de la période. Il donne le MOIS du versement.
   */
  conditionsLe: Date | null;
  /** La dernière condition est la vérification, finie après le paiement : l'espace le dit. */
  verifieeApresPaiement: boolean;
  /** Challenge commencé avant 2027 (décembre 2026) : la date de son règlement, quel que soit le contrat. */
  reglementSeul: boolean;
}

/** La prime (ou le versement) derrière un `factureId`, avec ses preuves et le seuil à atteindre. */
async function lirePrime(id: string) {
  let prime = await prisma.challengePrime.findUnique({ where: { id } });
  let versement = null;
  if (!prime) {
    versement = await prisma.challengePrimeVersement.findUnique({ where: { id } });
    if (!versement) {
      // Ligne refaite (« ramener au niveau », complément rouvert) : son identifiant est neuf, la prime ou le
      // versement la retrouve par sa commission. Sans cela, sa date promise serait perdue.
      const [ligne] = await prisma.commissionApporteur.findMany({
        where: { factureId: id, activite: ACTIVITE_PRIME_CHALLENGE },
        select: { id: true },
      });
      if (ligne) {
        prime = await prisma.challengePrime.findFirst({ where: { commissionId: ligne.id } });
        versement = prime
          ? null
          : await prisma.challengePrimeVersement.findFirst({ where: { commissionId: ligne.id } });
      }
    }
    if (versement) {
      prime = await prisma.challengePrime.findUnique({ where: { id: versement.primeId } });
    }
  }
  if (!prime) return null;
  const challenge = await prisma.challengeApporteur.findUnique({
    where: { id: prime.challengeId },
    select: {
      reglement: true,
      seuil: true,
      niveau: true,
      debutLe: true,
      finLe: true,
      publieAt: true,
      reserveApresId: true,
    },
  });
  if (!challenge) return null;
  let seuils = [challenge.seuil];
  let niveaux: NiveauPublie[] = [];
  let ligne: LignePayee | null = null;
  let rangPremier: number | null = null;
  if (!versement && prime.commissionId && comprendUnePrime(challenge.reglement)) {
    const premier = await prisma.challengePrimeVersement.findFirst({
      where: { primeId: prime.id, commissionId: prime.commissionId },
      select: { palierRang: true, versionReglement: true },
    });
    if (premier) {
      rangPremier = premier.palierRang;
      niveaux = await prisma.challengePalier.findMany({
        where: {
          challengeId: prime.challengeId,
          versionReglement: premier.versionReglement ?? prime.versionReglement ?? 1,
        },
        select: { rang: true, seuilJournees: true, montantHtCents: true },
      });
    }
  }
  if (versement) {
    const rang = versement.palierRang;
    const paliers = await prisma.challengePalier.findMany({
      where: {
        challengeId: prime.challengeId,
        versionReglement: versement.versionReglement ?? prime.versionReglement ?? 1,
        rang: { lte: rang },
      },
      select: { rang: true, seuilJournees: true, montantHtCents: true },
    });
    if (!paliers.some((p) => p.rang === rang)) return null;
    // Les niveaux sautés sont payés par cette ligne : chacun garde sa date, comme sur une facture reçue.
    const engages = await prisma.challengePrimeVersement.findMany({
      where: {
        primeId: prime.id,
        statut: { in: [...STATUTS_VERSEMENT_ENGAGE] },
        palierRang: { lt: rang },
      },
      select: { palierRang: true, montantHtCents: true },
    });
    const dejaPaye = Math.max(0, ...engages.map((v) => v.palierRang));
    seuils = paliers.filter((p) => p.rang > dejaPaye).map((p) => p.seuilJournees);
    niveaux = paliers;
    ligne = {
      rang,
      avantCents: engages.reduce((n, v) => n + v.montantHtCents, 0),
      montantCents: versement.montantHtCents,
    };
  }
  const preuves = Array.isArray(prime.preuves) ? (prime.preuves as unknown as PreuveDePrime[]) : [];
  const paye = jourDuSeuil(parPaiement(preuves), Math.min(...seuils));
  const reglementSeul = !(challenge.debutLe && challenge.debutLe.getUTCFullYear() >= 2027);
  const verifiees = await verifieesAuSeuil(challenge.reglement, preuves, seuils);
  const publieLe = challenge.publieAt ? jourParis(challenge.publieAt) : null;
  // Une date unique au règlement : la prime ne naît qu'après le dernier jour de la période.
  const finLe =
    DATE_FIXE.test(sansExemples(challenge.reglement)) && !naitAuFranchissement(challenge)
      ? (prime.fenetreFinLe ?? challenge.finLe).toISOString().slice(0, 10)
      : null;
  const verifieLe = verifiees[seuils.indexOf(Math.min(...seuils))];
  const conditions =
    paye && !reglementSeul
      ? [verifieLe, publieLe, finLe].reduce<string>((a, b) => plusTard(a, b), paye)
      : paye;
  const [premiere] = await datesPromisesDeLaLigne({
    reglement: challenge.reglement,
    apporteurId: prime.apporteurId,
    preuves,
    seuils,
    niveaux,
    ligne,
    rangPremier,
    verifiees,
    publieLe,
  });
  return {
    promise: premiere ? jourEnDate(premiere) : null,
    seuilPayeLe: paye ? jourEnDate(paye) : null,
    conditionsLe: conditions ? jourEnDate(conditions) : null,
    verifieeApresPaiement:
      !reglementSeul && !!paye && !!verifieLe && verifieLe > paye && verifieLe === conditions,
    reglementSeul,
  };
}

/**
 * L'échéance de chaque prime parmi ces lignes. `emission` : le jour d'émission de la pièce ; absent,
 * celui de la ligne. Une lecture en échec LÈVE : jamais une date plus tardive en silence.
 */
export async function echeancesPrimes(
  lignes: readonly LigneAEcheance[],
  emission?: Date,
): Promise<EcheancePrime[]> {
  const out: EcheancePrime[] = [];
  for (const l of lignes.filter(estPrimeChallenge)) {
    const lue = await lirePrime(l.factureId);
    const promise = lue?.promise ?? null;
    const contexte = {
      seuilPayeLe: lue?.seuilPayeLe ?? null,
      conditionsLe: lue?.conditionsLe ?? null,
      verifieeApresPaiement: lue?.verifieeApresPaiement ?? false,
      reglementSeul: lue?.reglementSeul ?? true,
    };
    const emiseLe = emission ?? l.autofactureEmiseAt ?? l.majAt;
    if (!promise || !emiseLe) {
      out.push({
        id: l.factureId,
        promise: null,
        depassee: false,
        depart: null,
        ...contexte,
      });
      continue;
    }
    const jourEmission = jourEnDate(jourParis(emiseLe));
    const depassee = promise.getTime() < jourEmission.getTime();
    const retenue = depassee ? jourEmission : promise;
    out.push({
      id: l.factureId,
      promise,
      depassee,
      depart: new Date(retenue.getTime() - ECHEANCE_JOURS * 86_400_000),
      ...contexte,
    });
  }
  return out;
}

/**
 * Le départ du délai de CHAQUE ligne, par `factureId` : paiement intégral du client pour une
 * commission, date promise au règlement (ramenée de 30 jours) pour une prime.
 */
export async function departsEcheance(
  lignes: readonly LigneAEcheance[],
  emission?: Date,
): Promise<Map<string, Date | null>> {
  const out = await paiementsIntegrauxParFacture(facturesClientDesLignes(lignes));
  for (const p of await echeancesPrimes(lignes, emission)) out.set(p.id, p.depart);
  return out;
}

/** Le départ le plus ANCIEN de ces lignes (une pièce n'a qu'une échéance : la plus stricte). */
export function departLePlusAncien(
  lignes: readonly { factureId: string }[],
  departs: ReadonlyMap<string, Date | null>,
): Date | null {
  return plusAncien(lignes.map((l) => departs.get(l.factureId)));
}

const plusAncien = (dates: ReadonlyArray<Date | null | undefined>): Date | null => {
  const t = dates.flatMap((d) => (d ? [d.getTime()] : []));
  return t.length ? new Date(Math.min(...t)) : null;
};

/** Le départ d'une PIÈCE : commissions et primes réunies, avec le détail de chaque prime. */
export async function departDeLaPiece(
  lignes: readonly LigneAEcheance[],
  emission?: Date,
): Promise<{ depart: Date | null; primes: EcheancePrime[] }> {
  const primes = await echeancesPrimes(lignes, emission);
  const client = await paiementIntegralLe(facturesClientDesLignes(lignes));
  return { depart: plusAncien([client, ...primes.map((p) => p.depart)]), primes };
}
