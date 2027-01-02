/**
 * Challenges d'apporteurs — les DONNÉES des lignes d'avancement d'un apporteur (lot 5-C4).
 *
 * Lecture seule. Le compte vient du même recompte que le constat (`recompterPrime`), les montants de la
 * prime et de ses commissions, les dates sont calculées : rien n'est écrit, rien n'est promis avant
 * qu'une prime existe en base. L'interface ne calcule rien.
 *
 * Éteint (ou hors espace V10) : `{ etat: "eteint" }`, sans aucune lecture.
 * Premiers pas (lot 5-E2) : la période est celle de l'apporteur, et un niveau atteint s'allume sans attendre
 * sa fin. Carte de l'année (lot 5-E4) : la période est commune, et chaque niveau s'allume et se date de même.
 * La présentation d'un contact n'a pas encore de ligne ici : `absent`.
 */
import { prisma } from "@/lib/prisma";

import { acceptationSuffisante } from "./acceptation-reglement";
import {
  lireVentes,
  niveauxPubliesIntacts,
  recompterPrime,
  type PreuveJournee,
} from "./challenge-constat";
import { naitAuFranchissement } from "./challenge-carte-annee";
import { etatDesJournees } from "./challenge-controle-comptage";
import { datePromise } from "./echeance-prime";
import { chargerReferences } from "./challenge-periode-personne";
import { periodePremiersPas } from "./challenge-premiers-pas";
import {
  attenteApresRapport,
  challengeConstatable,
  estPrimeRetablie,
  fenetreDeLaPrime,
  jourParisDe,
  reglementExclutToutDecompte,
  type StatutChallenge,
} from "./challenge-regles";
import { espaceV10Pour } from "./design-v10/interrupteur-espace-v10";
import {
  journeesPretes,
  lirePaliers,
  niveauDe,
  niveauxDeLaPersonne,
  paliersCouverts,
  type DatesContrat,
  type Palier,
} from "./challenge-paliers";
import { lirePrimeCompriseDe, type PrimeComprise } from "./challenge-prime-comprise";
import { challengesEspaceActifs } from "./interrupteur-challenges-espace";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { commissionsDeLaPrime, niveauxSurs, STATUTS_COMMISSION_ETEINTE } from "./prime-challenge";
import { CONTRAT_DEJA_REGARDE, preuvesSousContrat } from "./prime-contrat-commande";
import { reglementRegardeLaCommande } from "./contrat-primes-reglement";
import { voiesDesPrimes } from "./primes-contrat-en-vigueur";
import { signalerErreurReseau } from "./signaler";
import { dateLimite } from "./versement-mensuel-regles";

/**
 * Jours entre la fin du contrôle (ou la date limite de paiement) et la date de versement promise. Ne sert
 * qu'aux règlements d'avant le versement mensuel ; les autres promettent le 10 du mois (`verseAuDixDuMois`).
 */
export const DELAI_VERSEMENT_JOURS_DEFAUT = 35;
/** Clé du réglage en base (`challenges_reglages`) qui remplace la valeur ci-dessus. */
export const CLE_REGLAGE_DELAI_VERSEMENT = "delai_versement_jours";

/** `neutre` : rien d'enregistré ; `en_cours` : prime enregistrée, pas validée ; `atteinte` : validée ou versée. */
export type EtatMarche = "neutre" | "en_cours" | "atteinte";

/** `non_retenue` : refusée ou reprise ; `en_verification` : le compte a baissé, décision attendue. */
export type EtatPrime = "enregistree" | "validee" | "versee" | "non_retenue" | "en_verification";

export interface MarcheAvancement {
  /** 1 = la plus basse. */
  marche: number;
  seuil: number;
  /** Montant TOTAL à ce niveau (« en tout »), jamais à additionner à un autre. */
  montantHtCents: number;
  etat: EtatMarche;
  /**
   * Jour « AAAA-MM-JJ » à partir duquel la marche peut être validée. Date interne : ne pas l'afficher
   * à l'apporteur. Nulle si inconnue (rapport pas encore daté, réclamation en cours) ou marche neutre.
   */
  validableAPartirDe: string | null;
  /** « Versée au plus tard le » ; nulle si la date ne peut pas être promise. */
  verseeAuPlusTard: string | null;
  /** Jour du virement qui a complété le montant de ce niveau. */
  verseeLe: string | null;
  /** Prime du mois comprise : ce que ce niveau ajoute pour CETTE personne ; 0 s'il est retiré. */
  ajouteHtCents?: number;
  /** Niveau retiré : la somme des deux primes que la personne a déjà. */
  dejaHtCents?: number;
  /** La prime du mois ne se lit pas : aucun montant ne se dit pour ce niveau. */
  sansMontant?: true;
}

export interface LigneJourneeComptee {
  /** Ce qui est compté : « formation » ne s'appelle jamais « Journée IA » à l'écran (lot 5-C2). */
  produit: "journee-ia" | "formation";
  /** Nom du client ; vide s'il ne se lit pas. */
  clientNom: string;
  jourFacture: string;
  journees: number;
  payeeLe: string | null;
}

export interface LigneAvancement {
  challengeId: string;
  titre: string;
  typeLigne: "marches" | "etapes_passees";
  periode: { debutLe: string; finLe: string; libelle: string | null; close: boolean };
  releve: { nombre: number; lignes: LigneJourneeComptee[] };
  /** Pour `etapes_passees` : seulement les marches atteintes ou en cours. */
  marches: MarcheAvancement[];
  prime: { etat: EtatPrime; montantHtCents: number } | null;
  /** « Primes en tout » ; nul tant qu'aucune prime n'est enregistrée, ou si elle n'est pas retenue. */
  totalEnregistreHtCents: number | null;
  cumulMention: boolean;
  /** Des niveaux comprennent la prime d'un challenge du mois ; absent : rien à en dire. */
  primeComprise?: {
    /** « mars 2031 ». */
    mois: string;
    primeHtCents: number;
    rangsVises: number[];
    attente: boolean;
    jusquAu: string;
  };
  /** Avenant refusé avant la publication : le challenge ne s'ouvre qu'avec l'avenant, jusqu'au dernier jour. */
  avenantRequis?: true;
  /** Contrat sans avenant : le versement se fait sur la facture de la personne. */
  surSaFacture?: true;
  /** Montant corrigé à la main par l'équipe. */
  corrigee?: true;
  /** Une somme validée est suspendue, ou attend des pièces. */
  suspendue?: true;
  /** Dates de la prime elle-même, quand aucun niveau affiché ne peut les dire (corrigée, challenge arrêté). */
  versement?: { verseeLe: string | null; verseeAuPlusTard: string | null };
}

export type ResultatAvancement =
  | { etat: "eteint" }
  /**
   * Challenge inconnu, pas encore commencé (pour cet apporteur), d'avant les niveaux, d'un genre qui n'a
   * pas de ligne ici, ou dont le règlement exclut tout décompte : aucun relevé.
   */
  | { etat: "absent" }
  /** Une source ne se lit pas : ne rien afficher plutôt qu'un chiffre faux. */
  | { etat: "indisponible" }
  | { etat: "ok"; ligne: LigneAvancement };

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

function plusJours(jour: string, n: number): string {
  const d = new Date(`${jour}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return enJour(d);
}

/** Versement mensuel (contrat 2.13). Un règlement publié avant garde son délai en jours. */
const verseAuDixDuMois = (reglement: string): boolean =>
  /au plus tard le 10 du mois qui suit/i.test(reglement.replace(/\s+/g, " "));

/**
 * « Versée au plus tard le » : la plus tardive de la date limite de paiement et du jour validable, plus le
 * délai ; ou le 10 du mois qui suit, si c'est la règle du règlement. Le jour validable vaut déjà « rapport +
 * attente ». Nulle sans date limite, sans jour validable, ou si le règlement n'attend aucun rapport : il
 * porte alors sa propre phrase, on n'en promet pas une autre.
 */
export function verseeAuPlusTard(e: {
  attenteAuReglement: boolean;
  paiementJusquAu: string | null;
  validableAPartirDe: string | null;
  delaiJours: number;
  auDixDuMoisSuivant?: boolean;
}): string | null {
  const { paiementJusquAu: limite, validableAPartirDe: validable } = e;
  if (!e.attenteAuReglement || limite === null || validable === null) return null;
  const depart = limite > validable ? limite : validable;
  return e.auDixDuMoisSuivant
    ? dateLimite(depart.slice(0, 7)).jour
    : plusJours(depart, e.delaiJours);
}

/** Pour chaque Journée comptée, commande par commande, le jour où elle est vérifiée. Nul : date inconnue. */
async function joursPrets(
  reglement: string,
  preuves: readonly PreuveJournee[],
): Promise<Array<Array<string | null>>> {
  return (await etatDesJournees({ reglement, preuves })).map((l) => l.map((x) => x.pretLe));
}

/** Le premier jour où les Journées prêtes suffisent à ce seuil (même règle que le versement). */
function validableAuSeuil(
  seuil: number,
  preuves: readonly PreuveJournee[],
  jours: ReadonlyArray<ReadonlyArray<string | null>>,
  contrat: DatesContrat,
): string | null {
  const dates = [...new Set(jours.flat().filter((j): j is string => j !== null))].sort();
  return (
    dates.find(
      (d) =>
        journeesPretes(
          preuves,
          contrat,
          (_, i) => jours[i]!.filter((j) => j !== null && j <= d).length,
        ) >= seuil,
    ) ?? null
  );
}

async function delaiVersementJours(): Promise<number> {
  const l = await prisma.challengeReglage.findUnique({
    where: { cle: CLE_REGLAGE_DELAI_VERSEMENT },
    select: { valeur: true },
  });
  const v = l?.valeur;
  return typeof v === "number" && Number.isInteger(v) && v >= 30 && v <= 365
    ? v
    : DELAI_VERSEMENT_JOURS_DEFAUT;
}

/** Les lignes du relevé, avec le nom du client. Les preuves viennent déjà du seul apporteur demandé. */
async function lignesDuReleve(preuves: readonly PreuveJournee[]): Promise<LigneJourneeComptee[]> {
  if (preuves.length === 0) return [];
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: preuves.map((p) => p.factureId) } },
    select: { id: true, devisId: true },
  });
  const devis = await prisma.devis.findMany({
    where: { id: { in: factures.map((f) => f.devisId).filter((d): d is string => !!d) } },
    select: { id: true, clientId: true },
  });
  const clients = await prisma.client.findMany({
    where: { id: { in: devis.map((d) => d.clientId).filter((c): c is string => !!c) } },
    select: { id: true, raisonSociale: true },
  });
  const devisDe = new Map(factures.map((f) => [f.id, f.devisId]));
  const clientDe = new Map(devis.map((d) => [d.id, d.clientId]));
  const nomDe = new Map(clients.map((c) => [c.id, c.raisonSociale]));
  return preuves.map((p) => ({
    produit: p.produit ?? "journee-ia",
    clientNom: nomDe.get(clientDe.get(devisDe.get(p.factureId) ?? "") ?? "") ?? "",
    jourFacture: p.jourFacture,
    journees: p.journees,
    payeeLe: p.payeeIntegralementLe,
  }));
}

/** Les ventes dont la commission est contestée : la validation les refuse, aucune date ne se promet. */
async function ventesContestees(
  apporteurId: string,
  preuves: readonly PreuveJournee[],
): Promise<Set<string>> {
  const l = await prisma.commissionApporteur.findMany({
    where: {
      apporteurId,
      parrainage: false,
      factureId: { in: preuves.map((p) => p.factureCleId ?? p.factureId) },
      litigeDepuis: { not: null },
    },
    select: { factureId: true },
  });
  return new Set(l.map((c) => c.factureId));
}

interface ArgentEnregistre {
  prime: LigneAvancement["prime"];
  total: number | null;
  /** Une somme validée est suspendue, ou attend des pièces : aucune date ne se promet. */
  retenue?: boolean;
  corrigee?: boolean;
  /** Jour du dernier virement, quand tout est viré. */
  verseLe?: string | null;
  etatDe: (p: Palier) => { etat: EtatMarche; verseeLe: string | null };
}

const NEUTRE = { etat: "neutre", verseeLe: null } as const;

/**
 * Ce que la base dit de la prime de CET apporteur : ses commissions, et un complément à valider. Ce qui reste à
 * valider ne dépasse jamais `couvert`, le plus haut niveau que la validation accepterait (compte et contrat).
 * Première commission éteinte : la validation refuse tout complément, il n'est pas annoncé.
 */
async function argentEnregistre(
  challengeId: string,
  apporteurId: string,
  primeHtCents: number,
  couvert: Palier | null,
): Promise<ArgentEnregistre> {
  const prime = await prisma.challengePrime.findFirst({ where: { challengeId, apporteurId } });
  if (!prime) return { prime: null, total: null, etatDe: () => NEUTRE };
  const montant = prime.montantHtCents ?? primeHtCents;
  const corrigee = (prime.montantCorrigeHtCents ?? null) !== null;
  if (prime.statut === "refusee" || prime.statut === "reprise")
    return {
      prime: { etat: "non_retenue", montantHtCents: montant },
      total: null,
      etatDe: () => NEUTRE,
    };
  if (prime.statut === "a_valider") {
    if (!couvert)
      return {
        prime: { etat: "en_verification", montantHtCents: montant },
        total: null,
        etatDe: () => NEUTRE,
      };
    const marche = Math.min(prime.palierRang ?? 1, couvert.marche);
    const du = marche < (prime.palierRang ?? 1) ? couvert.montantHtCents : montant;
    return {
      prime: { etat: "enregistree", montantHtCents: du },
      total: du,
      corrigee,
      etatDe: (p) => (p.marche <= marche ? { etat: "en_cours", verseeLe: null } : NEUTRE),
    };
  }

  const lignes = await commissionsDeLaPrime(prisma, prime);
  const vivantes = lignes.filter((l) => !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut));
  const versees = lignes
    .filter((l) => l.commission.statut === "versee")
    .sort(
      (a, b) => (a.commission.verseeAt?.getTime() ?? 0) - (b.commission.verseeAt?.getTime() ?? 0),
    );
  const somme = (l: typeof lignes) => l.reduce((n, x) => n + x.montantCents, 0);
  const verse = somme(versees);
  /** Le jour du virement qui a fait atteindre ce montant. */
  const jourDuVirement = (cible: number): string | null => {
    let n = 0;
    for (const l of versees) {
      n += l.montantCents;
      if (n >= cible) return l.commission.verseeAt ? jourParisDe(l.commission.verseeAt) : null;
    }
    return null;
  };
  const marcheVersee = (p: Palier) =>
    verse >= p.montantHtCents
      ? { etat: "atteinte" as const, verseeLe: jourDuVirement(p.montantHtCents) }
      : null;

  if (prime.statut === "a_reprendre")
    // Seul ce qui est déjà viré reste dit ; le reste attend la décision.
    return {
      prime: { etat: "en_verification", montantHtCents: montant },
      total: verse > 0 ? verse : null,
      etatDe: (p) => marcheVersee(p) ?? NEUTRE,
    };

  const engage = somme(vivantes);
  const premiereVit = vivantes.some((l) => l.commission.id === prime.commissionId);
  const complement = (
    await prisma.challengePrimeVersement.findMany({
      where: { primeId: prime.id, statut: "a_valider" },
      select: { palierRang: true, montantHtCents: true },
    })
  )
    .filter((v) => premiereVit && v.palierRang <= (couvert?.marche ?? 0))
    .sort((a, b) => b.palierRang - a.palierRang)[0];
  const total = engage + (complement?.montantHtCents ?? 0);
  // Commission annulée ou retenue à la main : plus rien n'est dû.
  if (total === 0)
    return {
      prime: { etat: "non_retenue", montantHtCents: montant },
      total: null,
      etatDe: () => NEUTRE,
    };
  return {
    corrigee,
    verseLe: engage > 0 && verse >= engage && !complement ? jourDuVirement(engage) : null,
    retenue: vivantes.some(
      ({ commission: c }) =>
        c.statut !== "versee" && (!!c.litigeDepuis || c.statut === "en_attente_vigilance"),
    ),
    prime: {
      etat: engage > 0 && verse >= engage && !complement ? "versee" : "validee",
      montantHtCents: total,
    },
    total,
    etatDe: (p) => {
      const v = marcheVersee(p);
      if (v) return v;
      if (engage >= p.montantHtCents) return { etat: "atteinte", verseeLe: null };
      return complement && p.marche <= complement.palierRang
        ? { etat: "en_cours", verseeLe: null }
        : NEUTRE;
    },
  };
}

/**
 * Ce que la prime du mois comprise ajoute à chaque niveau publié, pour cette personne. Sans objet, ou aucune
 * vente ce mois-là : rien, l'écran reste celui d'avant.
 */
function pourLaPersonne(
  publies: readonly Palier[],
  gardes: readonly Palier[],
  comprise: PrimeComprise,
  surs: readonly Palier[] | null,
  nbJournees: number,
): (p: Palier) => Partial<MarcheAvancement> {
  const illisible = comprise.etat === "illisible";
  const j = comprise.etat === "lue" ? comprise.primeHtCents : 0;
  if (!illisible && !(comprise.etat === "lue" && (j > 0 || comprise.attente))) return () => ({});
  const lisibles = illisible ? (surs ?? []) : gardes;
  return (p) => {
    const i = lisibles.findIndex((g) => g.marche === p.marche);
    if (i >= 0)
      return {
        ajouteHtCents: lisibles[i]!.montantHtCents - (lisibles[i - 1]?.montantHtCents ?? 0),
      };
    if (illisible) return { ajouteHtCents: 0, sansMontant: true };
    const acquis = lisibles.filter((g) => g.marche < p.marche && g.seuil <= nbJournees).at(-1);
    return { ajouteHtCents: 0, dejaHtCents: j + (acquis?.montantHtCents ?? 0) };
  };
}

/** Par instant de page : un objet `Date` neuf relit ; l'entrée disparaît avec lui. */
const ventesDeLaPage = new WeakMap<Date, ReturnType<typeof lireVentes>>();

function ventesUneSeuleFois(maintenant: Date): ReturnType<typeof lireVentes> {
  let lues = ventesDeLaPage.get(maintenant);
  if (!lues) {
    // Auto-achats et formations toujours lus : chaque challenge écarte ensuite selon son règlement.
    lues = lireVentes(true, true, true);
    ventesDeLaPage.set(maintenant, lues);
  }
  return lues;
}

/**
 * La ligne d'avancement d'UN challenge pour UN apporteur. `apporteurId` vient du jeton vérifié par la page :
 * jamais d'une saisie. Une page passe le MÊME objet `maintenant` pour tous ses challenges : les ventes
 * ne sont alors lues qu'une fois.
 */
export async function avancementChallenge(
  apporteurId: string,
  challengeId: string,
  maintenant: Date,
): Promise<ResultatAvancement> {
  if (!challengesEspaceActifs() || !challengesPaliersActifs() || !espaceV10Pour(apporteurId))
    return { etat: "eteint" };
  try {
    return await calculer(apporteurId, challengeId, maintenant);
  } catch (err) {
    signalerErreurReseau("avancement challenge", err);
    return { etat: "indisponible" };
  }
}

const numerosDesPieces = (preuves: unknown): string[] =>
  (Array.isArray(preuves) ? preuves : []).map((p) => String((p as { numero?: unknown }).numero));

async function calculer(
  apporteurId: string,
  challengeId: string,
  maintenant: Date,
): Promise<ResultatAvancement> {
  const aujourdhui = jourParisDe(maintenant);
  const c = await prisma.challengeApporteur.findUnique({
    where: { id: challengeId },
    select: {
      id: true,
      titre: true,
      suspenduLe: true,
      statut: true,
      publieAt: true,
      archiveAt: true,
      debutLe: true,
      finLe: true,
      paiementJusquAu: true,
      seuil: true,
      primeHtCents: true,
      reglement: true,
      niveau: true,
      version: true,
      typeLigne: true,
      cumulMention: true,
      periodeLibelle: true,
      produit: true,
      produitsEligibles: true,
      prixNetMinimumCents: true,
      critere: true,
      affiche: true,
      reglementSha256: true,
      dureeIndividuelleJours: true,
      departAuPlusTotLe: true,
      entrantsDepuis: true,
      entrantsJusquAu: true,
      acceptationRequise: true,
      reserveApresId: true,
    },
  });
  if (!c) return { etat: "absent" };
  const niveau = niveauDe(c);
  const premiersPas = niveau === "demarrage";
  // « Premiers pas » et les challenges réservés : chacun a SA période.
  const saPeriode = premiersPas || !!c.reserveApresId;
  // La prime naît au franchissement, et chaque niveau a sa propre date de versement.
  const auFranchissement = premiersPas || naitAuFranchissement(c);
  if (
    c.niveau === null ||
    reglementExclutToutDecompte(c.reglement) ||
    niveau === "cooptation" ||
    (premiersPas && !c.dureeIndividuelleJours) ||
    c.typeLigne === "presentes" ||
    aujourdhui < enJour(c.debutLe) ||
    !challengeConstatable({
      debutLe: enJour(c.debutLe),
      finLe: enJour(c.finLe),
      statut: c.statut as StatutChallenge,
      archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
    })
  )
    return { etat: "absent" };
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { signeParSocieteAt: true, resilieAt: true, signatureApporteur: true },
  });
  if (!apporteur) return { etat: "absent" };
  const paliers = (await lirePaliers([c])).get(c.id);
  // Niveaux ou règlement changés depuis la publication : ni constat ni validation, donc aucun chiffre.
  if (!paliers || !niveauxPubliesIntacts(c, paliers)) return { etat: "indisponible" };
  // Une prime rétablie par une personne se recompte comme à la validation.
  const enBase = await prisma.challengePrime.findFirst({
    where: { challengeId: c.id, apporteurId },
    select: {
      motif: true,
      creeePar: true,
      preuves: true,
      fenetreDebutLe: true,
      fenetreFinLe: true,
      fenetrePaiementJusquAu: true,
    },
  });
  // SA période (contresignature, ou la fenêtre écrite sur sa prime).
  const propre = saPeriode
    ? periodePremiersPas(
        (await chargerReferences([c]))[0]!,
        apporteur.signeParSocieteAt ? jourParisDe(apporteur.signeParSocieteAt) : null,
        enBase,
      )
    : null;
  if (saPeriode && (!propre || aujourdhui < propre.debutLe)) return { etat: "absent" };
  const debutLe = propre?.debutLe ?? enJour(c.debutLe);
  const finLe = propre?.finLe ?? enJour(c.finLe);
  // Le délai de versement part de la date limite commune. Premiers pas et Carte de l'année : chaque niveau a sa propre date, comptée
  // depuis SON paiement (déjà dans le jour validable), ou depuis la publication si elle est plus tardive.
  const departDuDelai = auFranchissement
    ? c.publieAt && jourParisDe(c.publieAt)
    : c.paiementJusquAu && enJour(c.paiementJusquAu);
  const recompte = await recompterPrime(
    {
      ...c,
      seuil: paliers[0]!.seuil,
      // Comme à la validation : la fenêtre écrite sur la prime ; créée à la main, ses seules pièces.
      fenetreEnregistree: enBase ? fenetreDeLaPrime(enBase) : null,
      ...(enBase?.creeePar ? { pieces: numerosDesPieces(enBase.preuves) } : {}),
    },
    apporteurId,
    estPrimeRetablie(enBase?.motif),
    () => ventesUneSeuleFois(maintenant),
  );
  const { nbJournees } = recompte;
  // Même garde que la validation : sans voie ouverte par le contrat ou le règlement, rien ne se promet.
  const voies = await voiesDesPrimes(
    [{ id: apporteurId, signatureApporteur: apporteur.signatureApporteur }],
    c,
    maintenant,
  );
  if (voies === null) return { etat: "indisponible" };
  const voie = voies.get(apporteurId);
  // Les Journées et le contrat que la validation regarderait.
  const regarde = await preuvesSousContrat(recompte, apporteur, c.reglement, paliers[0]!.seuil);
  const { preuves, contrat } = regarde;
  const refuse =
    !voie ||
    voie === "ferme" ||
    (contrat === CONTRAT_DEJA_REGARDE &&
      !reglementRegardeLaCommande(c.reglement) &&
      voie !== "autofacture");
  // La prime du mois comprise (« Premiers pas » seulement) : les niveaux de CETTE personne.
  const comprise: PrimeComprise = premiersPas
    ? await lirePrimeCompriseDe({
        challenge: { ...c, version: c.version ?? null },
        apporteurId,
        aujourdhui,
        recompter: recompterPrime,
        ventes: () => ventesUneSeuleFois(maintenant),
      })
    : { etat: "sans_objet" };
  const surs = comprise.etat === "illisible" ? niveauxSurs(c.reglement, paliers) : null;
  const { pourVerser, pourGarder } = niveauxDeLaPersonne(paliers, comprise, surs);
  const couverts = refuse ? [] : paliersCouverts(pourVerser, preuves, contrat);
  const couvert = couverts.at(-1)?.palier ?? null;
  const argent = await argentEnregistre(c.id, apporteurId, c.primeHtCents, couvert);
  // Une marche ne s'allume qu'une fois la période close (le virement déjà fait reste dit). Premiers pas et
  // Carte de l'année : la prime naît au franchissement, sa marche s'allume avec elle.
  const close = aujourdhui > finLe;
  const etats = paliers.map((p) => {
    // Un niveau retiré (ou illisible) reste neutre, même si sa somme égale celle d'un niveau plus bas.
    const g = (comprise.etat === "illisible" ? (surs ?? []) : pourGarder).find(
      (x) => x.marche === p.marche,
    );
    const e = g ? argent.etatDe(g) : NEUTRE;
    return { p, ...(auFranchissement || close || e.verseeLe ? e : NEUTRE) };
  });
  const tient = ["enregistree", "validee", "versee"].includes(argent.prime?.etat ?? "");
  // La date de la prime elle-même : montant corrigé ou challenge arrêté, aucun niveau affiché ne la dit.
  const direLaPrime = tient && (!!argent.corrigee || !!c.suspenduLe);
  const aDater =
    etats.some((e) => e.etat !== "neutre" && !e.verseeLe) ||
    (direLaPrime && argent.prime?.etat !== "versee" && (auFranchissement || close));
  const contestees = aDater ? await ventesContestees(apporteurId, preuves) : new Set<string>();
  const jours = (aDater ? await joursPrets(c.reglement, preuves) : []).map((l, i) =>
    contestees.has(preuves[i]!.factureCleId ?? preuves[i]!.factureId) ? l.map(() => null) : l,
  );
  // « Valider » refuse tant que l'accord demandé par le règlement manque : aucune date ne se promet.
  const accordDonne = !aDater || (await acceptationSuffisante(c, apporteurId));
  const delaiJours = aDater ? await delaiVersementJours() : DELAI_VERSEMENT_JOURS_DEFAUT;
  const dates = (p: Palier) => {
    // Le montant est « en tout » : une part suspendue empêche aussi de dater le niveau du dessus.
    const dater =
      accordDonne && !argent.retenue && couverts.some((x) => x.palier.marche === p.marche);
    const validable = dater ? validableAuSeuil(p.seuil, preuves, jours, contrat) : null;
    const calculee = verseeAuPlusTard({
      attenteAuReglement: attenteApresRapport(c.reglement) !== null,
      paiementJusquAu: departDuDelai,
      validableAPartirDe: validable,
      delaiJours,
      auDixDuMoisSuivant: verseAuDixDuMois(c.reglement),
    });
    // La date ÉCRITE au règlement publié, lue comme pour la facture ; le calcul ne sert que s'il n'en dit pas.
    const ecrite =
      calculee &&
      datePromise(c.reglement, preuves, p.seuil, {
        verifieLe: validable,
        publieLe: c.publieAt && jourParisDe(c.publieAt),
      });
    return {
      validableAPartirDe: validable,
      verseeAuPlusTard: ecrite ? enJour(ecrite) : calculee,
    };
  };
  const enPlus = pourLaPersonne(paliers, pourGarder, comprise, surs, nbJournees);
  const marches = etats.map(({ p, etat, verseeLe }): MarcheAvancement => {
    return {
      ...enPlus(p),
      marche: p.marche,
      seuil: p.seuil,
      montantHtCents: p.montantHtCents,
      etat,
      ...(etat !== "neutre" && !verseeLe
        ? dates(p)
        : { validableAPartirDe: null, verseeAuPlusTard: null }),
      verseeLe,
    };
  });
  const typeLigne = c.typeLigne === "etapes_passees" ? "etapes_passees" : "marches";
  return {
    etat: "ok",
    ligne: {
      challengeId: c.id,
      titre: c.titre,
      typeLigne,
      periode: { debutLe, finLe, libelle: c.periodeLibelle ?? null, close },
      releve: { nombre: nbJournees, lignes: await lignesDuReleve(recompte.preuves) },
      marches:
        typeLigne === "etapes_passees" ? marches.filter((m) => m.etat !== "neutre") : marches,
      prime: argent.prime,
      totalEnregistreHtCents: argent.total,
      cumulMention: c.cumulMention ?? false,
      ...(comprise.etat === "lue" && (comprise.primeHtCents > 0 || comprise.attente)
        ? {
            primeComprise: {
              mois: comprise.mois,
              primeHtCents: comprise.primeHtCents,
              rangsVises: comprise.rangsVises,
              attente: comprise.attente,
              jusquAu: comprise.jusquAu,
            },
          }
        : {}),
      ...(voie === "ferme" ? { avenantRequis: true as const } : {}),
      ...(voie === "facture_apporteur" && tient && argent.prime?.etat !== "versee"
        ? { surSaFacture: true as const }
        : {}),
      ...(argent.corrigee && tient ? { corrigee: true as const } : {}),
      ...(argent.retenue && tient ? { suspendue: true as const } : {}),
      ...(direLaPrime
        ? {
            versement: {
              verseeLe: argent.verseLe ?? null,
              verseeAuPlusTard:
                argent.prime?.etat !== "versee" && couverts.length > 0
                  ? dates(couverts.at(-1)!.palier).verseeAuPlusTard
                  : null,
            },
          }
        : {}),
    },
  };
}
