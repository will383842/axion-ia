/**
 * Challenges d'apporteurs — lecture et écriture de la table `challenges_apporteur`.
 *
 * Ce module ne lit JAMAIS une donnée d'apporteur : ni commande, ni facture, ni attribution. Les
 * vues de l'espace (`VueEncartChallenge`, `VueReglementChallenge`) n'ont aucun champ propre à une
 * personne. Un brouillon n'est lu que par la console.
 */
import { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { verifierAjoutCartes } from "./challenge-affiche-ajout";
import { lireFaitsAffiche, type FaitsReglement } from "./challenge-affiche-paliers";
import { afficheDepuisBase, validerAffiche, type Affiche } from "./challenge-affiche-cartes";
import { reglementDitNonCumul } from "./challenge-encart";
import { MESSAGES_ERREUR, type CodeErreur } from "./challenge-messages";
import { colonnesNiveaux, lireNiveauxMontres, type NiveauMontre } from "./challenge-niveaux";
import { lirePaliers, niveauDe, type Palier } from "./challenge-paliers";
import { accordAffiche } from "./accord-affiche";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { challengesEspaceActifs } from "./interrupteur-challenges-espace";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

import {
  annonceAVenir,
  annonceVisible,
  clauseNonLue,
  empreinteChallenge,
  fenetreAnnonce,
  accordDuReglement,
  lireConditionDePrix,
  periodeEnLettres,
  periodesSeChevauchent,
  prixCiteSansEtreLu,
  reglementVisible,
  type CritereChallenge,
  type ProduitChallenge,
  type SaisieChallenge,
  type StatutChallenge,
  PRODUITS_CHALLENGE,
} from "./challenge-regles";
import { formulesInterdites } from "./challenge-textes-interdits";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);
const deJour = (j: string): Date => new Date(`${j}T00:00:00.000Z`);
/** « AAAA-MM-JJ » du jour de Paris (local : ce module ne tire pas le module des autofactures). */
const jourDeParis = (d: Date): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);

/** Ce que l'encart de l'espace reçoit : la règle, rien d'autre. */
export interface VueEncartChallenge {
  /** Le challenge affiché : le lien « Lire le règlement » vise CE challenge. */
  id: string;
  titre: string;
  produit: ProduitChallenge;
  seuil: number;
  primeHtCents: number;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  /** Vrai seulement si le règlement de CE challenge porte la clause de non-cumul. */
  nonCumulAuReglement?: boolean;
  /** Le règlement demande un accord avant le versement (l'affiche ne dit plus « aucune inscription »). */
  acceptationRequise?: boolean;
  /** Cartes de l'affiche figées à la publication ; null si aucune. */
  affiche: Affiche | null;
  // Les trois champs suivants n'existent que réglage des niveaux allumé, et seulement s'il y a lieu.
  /** Au moins deux niveaux, du plus bas au plus haut ; chaque montant est un total. */
  niveaux?: readonly NiveauMontre[];
  /** Aperçu de la console seulement : les apporteurs ne voient pas ce challenge. */
  aTaire?: true;
  /** À plusieurs niveaux : conditions et dates lues dans le règlement, pour l'affiche. */
  faits?: FaitsReglement;
  /** Le règlement pose un prix minimum par Journée. */
  prixMinimum?: boolean;
  /** Les autres challenges en cours en même temps que celui-ci. */
  autres?: readonly VueEncartChallenge[];
  /** Les autres challenges « À venir » (paliers allumés seulement), dans l'ordre de leur premier jour. */
  suivants?: VueEncartChallenge[];
}

/** Ce que la page du règlement reçoit : le texte publié. */
export interface VueReglementChallenge {
  titre: string;
  reglement: string;
  debutLe: string;
  finLe: string;
  /** Jour de Paris de l'arrêt, pour un challenge archivé lisible ; null sinon. */
  arreteLe: string | null;
}

/** Une ligne de la liste des règlements passés : titre et période, rien d'autre. */
export interface LigneReglementPasse {
  id: string;
  titre: string;
  debutLe: string;
  finLe: string;
}

const selectEncart = () => ({
  id: true,
  titre: true,
  produit: true,
  seuil: true,
  primeHtCents: true,
  paiementJusquAu: true,
  affiche: true,
  reglement: true,
  debutLe: true,
  finLe: true,
  ...colonnesNiveaux(),
});

type LigneEncart = {
  id: string;
  titre: string;
  produit: string;
  seuil: number;
  primeHtCents: number;
  paiementJusquAu: Date | null;
  affiche: unknown;
  reglement: string;
  debutLe: Date;
  finLe: Date;
  version?: number | null;
  niveau?: string | null;
};

/** `null` : rien n'est montré (niveaux illisibles ou règle propre à chacun) ; le règlement reste lisible. */
async function versEncart(c: LigneEncart): Promise<VueEncartChallenge | null> {
  const niveaux = await lireNiveauxMontres(c);
  if (niveaux === "a_taire") return null;
  return {
    id: c.id,
    titre: c.titre,
    produit: c.produit as ProduitChallenge,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    debutLe: enJour(c.debutLe),
    finLe: enJour(c.finLe),
    paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : null,
    nonCumulAuReglement: reglementDitNonCumul(c.reglement),
    ...accordAffiche(c.reglement),
    affiche: afficheDepuisBase(c.affiche),
    ...(niveaux ? { niveaux, faits: lireFaitsAffiche(c.reglement) } : {}),
    ...(challengesPaliersActifs() && lireConditionDePrix(c.reglement).etat !== "aucune"
      ? { prixMinimum: true }
      : {}),
  };
}

/**
 * Le challenge publié dont la période contient `aujourdhui` (jour de Paris), sinon null. Réglage des
 * niveaux allumé : les autres challenges en cours le suivent dans `autres`.
 */
export async function lireEncartChallenge(aujourdhui: string): Promise<VueEncartChallenge | null> {
  const where = {
    statut: "publie",
    debutLe: { lte: deJour(aujourdhui) },
    finLe: { gte: deJour(aujourdhui) },
  };
  if (!challengesPaliersActifs()) {
    const c = await prisma.challengeApporteur.findFirst({
      where,
      orderBy: { debutLe: "desc" },
      select: selectEncart(),
    });
    return c ? versEncart(c) : null;
  }
  const lignes = await prisma.challengeApporteur.findMany({
    where,
    orderBy: [{ debutLe: "desc" }, { finLe: "asc" }, { id: "asc" }],
    select: selectEncart(),
  });
  const vues = await Promise.all(lignes.map(versEncart));
  const [premier, ...autres] = vues.filter((v) => v !== null);
  if (!premier) return null;
  return autres.length ? { ...premier, autres } : premier;
}

/**
 * L'annonce du challenge du MOIS SUIVANT, dès le 20 : le challenge publié dont le premier jour
 * tombe dans la fenêtre d'annonce, le plus proche d'abord. Hors fenêtre : `null` SANS requête (rien
 * ne s'annonce avant le 20). L'annonce s'ajoute à l'encart en cours : elle ne le remplace pas.
 *
 * Paliers allumés : TOUS les challenges annoncés et pas encore commencés (`annonceAVenir`, J-3 ou J-7
 * pour les temps forts) ; les suivants sont dans `suivants`.
 */
export async function lireAnnonceChallenge(aujourdhui: string): Promise<VueEncartChallenge | null> {
  if (challengesPaliersActifs()) {
    const lus = await prisma.challengeApporteur.findMany({
      where: { statut: "publie", debutLe: { gt: deJour(aujourdhui) } },
      orderBy: [{ debutLe: "asc" }, { finLe: "asc" }, { id: "asc" }],
      select: selectEncart(),
    });
    const annonces = lus.filter((c) =>
      annonceAVenir(
        { statut: "publie", debutLe: enJour(c.debutLe), finLe: enJour(c.finLe) },
        aujourdhui,
      ),
    );
    const vues = await Promise.all(annonces.map(versEncart));
    const [premier, ...suivants] = vues.filter((v) => v !== null);
    if (!premier) return null;
    return suivants.length > 0 ? { ...premier, suivants } : premier;
  }
  const fenetre = fenetreAnnonce(aujourdhui);
  if (fenetre === null) return null;
  const c = await prisma.challengeApporteur.findFirst({
    where: {
      statut: "publie",
      debutLe: { gte: deJour(fenetre.debutMin), lte: deJour(fenetre.debutMax) },
    },
    orderBy: { debutLe: "asc" },
    select: selectEncart(),
  });
  return c ? versEncart(c) : null;
}

/** Ce que l'e-mail du contrat dit du challenge du mois : titre, période et règlement PUBLIÉS. */
export interface VueChallengeDuMois {
  titre: string;
  periode: string;
  reglement: string;
}

/**
 * Le challenge du mois à montrer dans l'e-mail du contrat : le challenge PUBLIÉ dont la période
 * couvre `aujourdhui` (jour de Paris par défaut), s'il passe le filtre des formules de pression.
 * Un titre ou un règlement refusé par le filtre : AUCUN bloc (un e-mail ne porte jamais de
 * pression ni de rareté — contrat anti-requalification). Aucun challenge publié, table illisible
 * ou absente : `null`, jamais d'erreur : l'e-mail part sans le bloc.
 */
export async function lireChallengeDuMois(
  aujourdhui: string = jourDeParis(new Date()),
): Promise<VueChallengeDuMois | null> {
  // Interrupteur de l'espace éteint : l'e-mail ne montre pas un challenge que l'espace cache.
  if (!challengesEspaceActifs()) return null;
  try {
    const c = await prisma.challengeApporteur.findFirst({
      where: {
        statut: "publie",
        debutLe: { lte: deJour(aujourdhui) },
        finLe: { gte: deJour(aujourdhui) },
      },
      orderBy: { debutLe: "desc" },
      select: { titre: true, reglement: true, debutLe: true, finLe: true },
    });
    if (!c) return null;
    if (formulesInterdites(c.titre).length > 0 || formulesInterdites(c.reglement).length > 0) {
      console.warn(
        "[challenge] titre ou règlement refusé par le filtre des formules de pression : l'e-mail part sans le bloc",
      );
      return null;
    }
    return {
      titre: c.titre,
      periode: periodeEnLettres(enJour(c.debutLe), enJour(c.finLe)),
      reglement: c.reglement,
    };
  } catch {
    // Table absente ou base en panne : l'e-mail du contrat ne dépend pas du challenge. Pas
    // d'alerte : l'espace et la console lisent la même table et signalent déjà, eux.
    console.warn("[challenge] challenge du mois illisible : l'e-mail part sans le bloc");
    return null;
  }
}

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
  return jourDeParis(c.archiveAt) >= enJour(c.debutLe);
}

/**
 * Le règlement DU challenge `id`, commencé à `aujourdhui` ; encore lisible après la fin ET après
 * l'archivage (le texte fonde la prime : seul l'encart disparaît à l'archivage). Un archivé
 * arrêté avant son début n'est jamais lisible.
 */
export async function lireReglementChallenge(
  id: string,
  aujourdhui: string,
): Promise<VueReglementChallenge | null> {
  const c = await prisma.challengeApporteur.findFirst({
    where: {
      id,
      statut: { in: ["publie", "archive"] },
      publieAt: { not: null },
    },
    select: {
      titre: true,
      reglement: true,
      debutLe: true,
      finLe: true,
      statut: true,
      publieAt: true,
      archiveAt: true,
    },
  });
  if (!c || !estLisible(c)) return null;
  // Le premier jour est jugé ici (fonction pure) : lisible dès le 20 du mois précédant le début, sans
  // interruption jusqu'au début et après (un archivé avant son début a déjà été écarté par estLisible).
  if (
    !reglementVisible(
      { statut: c.statut as StatutChallenge, debutLe: enJour(c.debutLe) },
      aujourdhui,
    )
  )
    return null;
  return {
    titre: c.titre,
    reglement: c.reglement,
    debutLe: enJour(c.debutLe),
    finLe: enJour(c.finLe),
    arreteLe: c.statut === "archive" && c.archiveAt ? jourDeParis(c.archiveAt) : null,
  };
}

/**
 * La règle d'UN challenge lisible (même contrôle que le règlement : publié ou archivé, jamais un
 * brouillon, premier jour passé ou annoncé), pour la page A4. Rien d'un apporteur n'est lu.
 */
export async function lireAfficheChallenge(
  id: string,
  aujourdhui: string,
): Promise<VueEncartChallenge | null> {
  const c = await prisma.challengeApporteur.findFirst({
    where: { id, statut: { in: ["publie", "archive"] }, publieAt: { not: null } },
    select: {
      id: true,
      titre: true,
      produit: true,
      seuil: true,
      primeHtCents: true,
      paiementJusquAu: true,
      affiche: true,
      reglement: true,
      debutLe: true,
      finLe: true,
      ...colonnesNiveaux(),
      statut: true,
      publieAt: true,
      archiveAt: true,
    },
  });
  if (!c || !estLisible(c)) return null;
  const debutLe = enJour(c.debutLe);
  if (
    debutLe > aujourdhui &&
    !annonceVisible({ statut: c.statut as StatutChallenge, debutLe }, aujourdhui) &&
    !(
      challengesPaliersActifs() &&
      annonceAVenir(
        { statut: c.statut as StatutChallenge, debutLe, finLe: enJour(c.finLe) },
        aujourdhui,
      )
    )
  )
    return null;
  return versEncart(c);
}

/**
 * Les règlements des challenges passés (terminés ou archivés), les plus récents d'abord : titre
 * et période seulement, aucun chiffre personnel, compteur, classement ni nombre de participants.
 */
export async function listerReglementsPasses(aujourdhui: string): Promise<LigneReglementPasse[]> {
  const l = await prisma.challengeApporteur.findMany({
    where: {
      statut: { in: ["publie", "archive"] },
      publieAt: { not: null },
      debutLe: { lte: deJour(aujourdhui) },
    },
    orderBy: [{ debutLe: "desc" }, { publieAt: "desc" }],
    select: {
      id: true,
      titre: true,
      debutLe: true,
      finLe: true,
      statut: true,
      publieAt: true,
      archiveAt: true,
    },
    take: 200,
  });
  return l
    .filter((c) => estLisible(c) && (c.statut === "archive" || enJour(c.finLe) < aujourdhui))
    .map((c) => ({
      id: c.id,
      titre: c.titre,
      debutLe: enJour(c.debutLe),
      finLe: enJour(c.finLe),
    }));
}

export interface ChallengeConsole extends SaisieChallenge {
  id: string;
  statut: StatutChallenge;
  reglementSha256: string | null;
  publieAt: Date | null;
  creeAt: Date;
  /** Version affichée : la publication refuse si la ligne a changé depuis. */
  version: string;
  /** Niveaux enregistrés, réglage allumé ; absent = un seul seuil. */
  niveaux?: readonly NiveauMontre[];
  /** Niveaux illisibles ou règle propre à chacun : les apporteurs ne voient pas ce challenge. */
  aTaire?: true;
  /** Jour de Paris de l'archivage ; null si non archivé. */
  archiveLe?: string | null;
  /** Décision d'annonce par e-mail : vide = jamais d'annonce (voir `etat-annonce-console.ts`). */
  annonceDecision: string | null;
  annonceDecideeAt: Date | null;
  annonceTermineeAt: Date | null;
}

type Ligne = {
  id: string;
  titre: string;
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  produit: string;
  critere: string;
  seuil: number;
  primeHtCents: number;
  reglement: string;
  affiche?: unknown;
  reglementSha256: string | null;
  statut: string;
  publieAt: Date | null;
  creeAt: Date;
  majAt: Date;
  archiveAt?: Date | null;
  annonceDecision?: string | null;
  annonceDecideeAt?: Date | null;
  annonceTermineeAt?: Date | null;
};

function versConsole(c: Ligne): ChallengeConsole {
  return {
    id: c.id,
    titre: c.titre,
    debutLe: enJour(c.debutLe),
    finLe: enJour(c.finLe),
    paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : null,
    produit: c.produit as ProduitChallenge,
    critere: c.critere as CritereChallenge,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    reglement: c.reglement,
    affiche: afficheDepuisBase(c.affiche),
    reglementSha256: c.reglementSha256,
    statut: c.statut as StatutChallenge,
    publieAt: c.publieAt,
    creeAt: c.creeAt,
    version: c.majAt.toISOString(),
    archiveLe: c.archiveAt ? jourDeParis(c.archiveAt) : null,
    annonceDecision: c.annonceDecision ?? null,
    annonceDecideeAt: c.annonceDecideeAt ?? null,
    annonceTermineeAt: c.annonceTermineeAt ?? null,
  };
}

export async function listerChallenges(): Promise<ChallengeConsole[]> {
  const l = await prisma.challengeApporteur.findMany({
    orderBy: [{ debutLe: "desc" }, { creeAt: "desc" }],
    take: 200,
  });
  return l.map(versConsole);
}

export async function lireChallenge(id: string): Promise<ChallengeConsole | null> {
  const c = await prisma.challengeApporteur.findUnique({ where: { id } });
  if (!c) return null;
  const niveaux = await lireNiveauxMontres(c);
  return {
    ...versConsole(c),
    ...(niveaux === "a_taire" ? { aTaire: true } : niveaux ? { niveaux } : {}),
  };
}

const donnees = (s: SaisieChallenge) => ({
  titre: s.titre,
  debutLe: deJour(s.debutLe),
  finLe: deJour(s.finLe),
  paiementJusquAu: s.paiementJusquAu ? deJour(s.paiementJusquAu) : null,
  produit: s.produit,
  critere: s.critere,
  seuil: s.seuil,
  primeHtCents: s.primeHtCents,
  reglement: s.reglement,
  // Colonne Json? : « aucune carte » est un NULL SQL, jamais le JSON « null ».
  affiche: s.affiche && s.affiche.cartes.length ? (s.affiche as object) : Prisma.DbNull,
});

/** Crée un BROUILLON (rien n'est visible d'un apporteur). */
export async function creerBrouillon(s: SaisieChallenge, auteur: string): Promise<string> {
  const c = await prisma.challengeApporteur.create({
    data: { ...donnees(s), statut: "brouillon", creePar: auteur },
    select: { id: true },
  });
  return c.id;
}

export type ResultatEcriture = { ok: true } | { ok: false; code: CodeErreur; message: string };

const refus = (code: CodeErreur) => ({ ok: false, code, message: MESSAGES_ERREUR[code] }) as const;

/** Modifie un brouillon, et seulement un brouillon : après publication, la règle est figée. */
export async function modifierBrouillon(id: string, s: SaisieChallenge): Promise<ResultatEcriture> {
  const r = await prisma.challengeApporteur.updateMany({
    where: { id, statut: "brouillon" },
    data: donnees(s),
  });
  return r.count === 1 ? { ok: true } : refus("pas_brouillon");
}

export interface OptionsPublication {
  /** Jour civil de Paris du geste (« AAAA-MM-JJ »). */
  aujourdhui: string;
  /** Case « Je publie un challenge déjà commencé », revérifiée par l'action. */
  confirmeDejaCommence: boolean;
  /**
   * L'annonce par e-mail est DÉCIDÉE avec la publication (fiche A5) : `a_envoyer`, l'auteur et
   * l'instant de la publication sont écrits dans la même écriture. Absent ou faux : décision vide.
   */
  annoncer?: boolean;
  /** Case « Chaque carte de l'affiche correspond à un article du règlement », revérifiée ici. */
  confirmeAffiche?: boolean;
}

/**
 * Les niveaux que ce challenge promet : ses paliers, sinon son seuil et sa prime uniques. Un code de refus si
 * ses paliers ne se lisent pas, ou s'il en a plusieurs alors qu'ils sont éteints (il paierait le premier).
 */
async function paliersAPublier(
  tx: Prisma.TransactionClient,
  c: {
    id: string;
    version: number | null;
    niveau: string | null;
    seuil: number;
    primeHtCents: number;
  },
): Promise<readonly Palier[] | "paliers_eteints" | "paliers_non_lus"> {
  const nb = await tx.challengePalier.count({
    where: { challengeId: c.id, versionReglement: c.version ?? 1 },
  });
  const unique = [{ marche: 1, seuil: c.seuil, montantHtCents: c.primeHtCents }];
  if (!challengesPaliersActifs() && nb > 1) return "paliers_eteints";
  // D'avant les paliers : le constat lui posera un palier égal à sa règle.
  if (nb === 0 && c.version === null && c.niveau === null) return unique;
  return (await lirePaliers([c], tx)).get(c.id) ?? "paliers_non_lus";
}

/**
 * Publie un brouillon : fige la règle (empreinte de la règle complète), refuse une période déjà
 * terminée, exige une confirmation si elle a déjà commencé, refuse un chevauchement avec un
 * challenge publié ou archivé (après son début), tous produits : deux primes d'un même niveau ne se
 * cumulent pas sur une même période (paliers éteints : tous niveaux confondus, comme avant). Transaction sérialisable : deux publications
 * simultanées ne passent pas toutes les deux.
 */
export async function publierChallenge(
  id: string,
  auteur: string,
  version: string,
  options: OptionsPublication,
): Promise<ResultatEcriture> {
  return prisma.$transaction(
    async (tx) => {
      const c = await tx.challengeApporteur.findUnique({ where: { id } });
      if (!c || c.statut !== "brouillon") return refus("pas_publiable");
      // Ce que l'administrateur a relu doit être ce qui est figé.
      if (c.majAt.toISOString() !== version) return refus("modifie");
      // Sans date limite, le constat ne crée aucune prime : on ne publie pas une règle sans issue.
      if (c.paiementJusquAu === null) return refus("sans_date_limite");
      // Une formation ne se publie pas : aucun règlement n'écrit encore son attente, son prix minimum ni
      // son poids, et le constat ne sait pas la compter. Liste illisible ou vide : refus aussi.
      const produits: unknown = c.produitsEligibles ?? [c.produit];
      const journee = (p: unknown) => (PRODUITS_CHALLENGE as readonly unknown[]).includes(p);
      if (
        !journee(c.produit) ||
        !Array.isArray(produits) ||
        produits.length === 0 ||
        !produits.every(journee)
      )
        return refus("formation");
      // Cartes de l'affiche : rejouées ICI (le règlement a pu changer depuis l'enregistrement) et
      // confirmées par la case, qui n'est exigée que s'il y a des cartes.
      const cartes = validerAffiche(c.affiche, c.reglement);
      if (!cartes.ok) return refus("affiche");
      if (cartes.valeur && !options.confirmeAffiche) return refus("cases");
      // Prix : un règlement publié ne se modifie plus. Ce contrôle ne porte que sur un brouillon.
      const paliers = await paliersAPublier(tx, c);
      if (typeof paliers === "string") return refus(paliers);
      if (
        prixCiteSansEtreLu(
          c.reglement,
          paliers.map((p) => p.montantHtCents),
        )
      )
        return refus("prix_non_lu");
      const prix = lireConditionDePrix(c.reglement);
      if (prix.etat === "minimum" && prixMinimumJourneeCents() !== prix.cents)
        return refus("prix_minimum_non_regle");
      const clause = clauseNonLue(c.reglement);
      if (clause) return refus(clause === "rapport" ? "rapport_non_lu" : "auto_achat_non_lu");
      // L'accord n'est exigé que si le texte publié le demande ET que l'espace permet de le donner ce jour-là.
      const accord = accordDuReglement(c.reglement);
      if (accord === "douteux") return refus("accord_non_lu");
      if (accord === "demande" && !(challengesPaliersActifs() && challengesEspaceActifs()))
        return refus("accord_eteint");
      const moi = { debutLe: enJour(c.debutLe), finLe: enJour(c.finLe) };
      if (moi.finLe < options.aujourdhui) return refus("termine");
      if (moi.debutLe < options.aujourdhui && !options.confirmeDejaCommence)
        return refus("deja_commence");
      const memes = await tx.challengeApporteur.findMany({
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
      // Non-cumul, niveau par niveau : toute prime de challenge en vigueur sur la période compte, quel que soit le
      // produit ; un archivé arrêté avant son début n'a jamais été en vigueur (ignoré).
      if (
        memes
          .filter((m) => estLisible(m) && (!parNiveau || niveauDe(m) === niveauDe(c)))
          .some((m) =>
            periodesSeChevauchent(moi, { debutLe: enJour(m.debutLe), finLe: enJour(m.finLe) }),
          )
      )
        return refus("chevauche");
      const maintenant = new Date();
      const r = await tx.challengeApporteur.updateMany({
        where: { id, statut: "brouillon" },
        data: {
          statut: "publie",
          publieAt: maintenant,
          publiePar: auteur,
          // Écrit seulement quand il change quelque chose : un challenge sans demande reste tel quel.
          ...(accord === "demande" || c.acceptationRequise
            ? { acceptationRequise: accord === "demande" }
            : {}),
          ...(options.annoncer
            ? {
                annonceDecision: "a_envoyer",
                annonceDecideePar: auteur,
                annonceDecideeAt: maintenant,
              }
            : {}),
          reglementSha256: empreinteChallenge(
            {
              titre: c.titre,
              debutLe: moi.debutLe,
              finLe: moi.finLe,
              paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : null,
              produit: c.produit as ProduitChallenge,
              critere: c.critere as CritereChallenge,
              seuil: c.seuil,
              primeHtCents: c.primeHtCents,
              reglement: c.reglement,
              affiche: cartes.valeur,
            },
            paliers,
          ),
        },
      });
      return r.count === 1 ? ({ ok: true } as const) : refus("modifie");
    },
    { isolationLevel: "Serializable" },
  );
}

/**
 * Archive un challenge publié (les droits déjà nés restent acquis) : il disparaît de l'espace. Si son
 * annonce était encore à envoyer, elle est annulée dans la même transaction : un challenge archivé
 * n'est jamais annoncé.
 */
export async function archiverChallenge(id: string): Promise<ResultatEcriture> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.challengeApporteur.updateMany({
      where: { id, statut: "publie" },
      data: { statut: "archive", archiveAt: new Date() },
    });
    if (r.count !== 1) return refus("pas_archivable");
    await tx.challengeApporteur.updateMany({
      where: { id, annonceDecision: "a_envoyer" },
      data: { annonceDecision: "annulee" },
    });
    return { ok: true } as const;
  });
}

/**
 * Décide l'annonce d'un challenge publié avant la fonction (fiche A6). N'ENVOIE RIEN : écrit la
 * décision `a_envoyer`, que le worker lira au passage suivant. Refus si le challenge n'est pas publié,
 * si sa période est terminée ou si une décision existe déjà ; l'écriture garde la décision vide (un
 * double clic n'écrit qu'une fois).
 */
export async function deciderAnnonce(
  id: string,
  auteur: string,
  aujourdhui: string,
): Promise<ResultatEcriture> {
  const c = await prisma.challengeApporteur.findUnique({
    where: { id },
    select: { statut: true, annonceDecision: true, finLe: true },
  });
  if (!c || c.statut !== "publie" || enJour(c.finLe) < aujourdhui)
    return refus("annonce_impossible");
  if (c.annonceDecision) return refus("annonce_deja_decidee");
  const r = await prisma.challengeApporteur.updateMany({
    where: { id, statut: "publie", annonceDecision: null },
    data: { annonceDecision: "a_envoyer", annonceDecideePar: auteur, annonceDecideeAt: new Date() },
  });
  return r.count === 1 ? { ok: true } : refus("annonce_deja_decidee");
}

/**
 * Fiche B6 : pose les cartes « propres » d'un challenge DÉJÀ publié. N'écrit QUE la colonne
 * `affiche` : ni le règlement, ni l'empreinte SHA-256, ni le statut, ni l'annonce. Les cartes sont
 * marquées hors empreinte, avec la date et l'auteur du geste. Le contrôle contre le règlement publié
 * est celui de la publication ; l'écriture exige une colonne encore vide (un double clic, ou un
 * second appel, n'écrit rien).
 */
export async function ajouterCartesAChallengePublie(
  id: string,
  auteur: string,
): Promise<ResultatEcriture> {
  const c = await prisma.challengeApporteur.findUnique({
    where: { id },
    select: { statut: true, publieAt: true, affiche: true, reglement: true },
  });
  if (!c) return refus("inconnu");
  const v = verifierAjoutCartes({
    statut: c.statut,
    publieAt: c.publieAt,
    afficheBrute: c.affiche,
    reglement: c.reglement,
  });
  if (!v.ok) return refus(v.code);
  const r = await prisma.challengeApporteur.updateMany({
    where: {
      id,
      statut: "publie",
      OR: [{ affiche: { equals: Prisma.DbNull } }, { affiche: { equals: Prisma.JsonNull } }],
    },
    data: {
      affiche: {
        ...v.valeur,
        horsEmpreinte: true,
        ajouteesLe: new Date().toISOString(),
        ajouteesPar: auteur,
      } as object,
    },
  });
  return r.count === 1 ? { ok: true } : refus("cartes_deja");
}
