/**
 * Challenges d'apporteurs — SIMULATION « qui toucherait quoi » (lot 5-C5). Lecture seule : rien n'est
 * écrit, aucune alerte, aucun e-mail.
 *
 * Aucun calcul de prime n'est refait ici : les Journées sont lues par `lireJournees`, comptées par
 * `compterParApporteur` et les niveaux lus par `palierDu`, comme au constat. Seule la mise en forme de
 * la période est reprise du constat ; un test compare les deux montants.
 *
 * `simulerChallenge` rend les lignes de TOUS les apporteurs : CONSOLE seulement, jamais importé par
 * `src/app/apporteur/**` (un test le garde). Aucun contrôle d'accès ici : la page ou l'action qui
 * appelle vérifie la session administrateur.
 */
import { estUuid } from "@/lib/alertes/cible-id";
import { prisma } from "@/lib/prisma";

import {
  compterParApporteur,
  lireJournees,
  type JourneeLue,
  type JourneeNonReconnue,
} from "./challenge-constat";
import { lirePaliers, niveauDe, palierDu, paliersCouverts, type Palier } from "./challenge-paliers";
import {
  challengeConstatable,
  fenetreDeCreation,
  finEffective,
  jourParisDe,
  lireConditionDePrix,
  periodesSeChevauchent,
  reglementExclutLAutoAchat,
  reglementExclutVentesAxion,
  seuilAtteint,
  MOTIF_REFUS_RECOMPTE,
} from "./challenge-regles";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { marquerVentesAxion } from "./origine-vente";
import { signalerErreurReseau } from "./signaler";
import {
  dejaEngageCents,
  MOTIF_COMPLEMENT_RETIRE,
  MOTIF_EFFACEMENT_RGPD,
  STATUTS_COMMISSION_ETEINTE,
} from "./prime-challenge";

/** Les écrans de 5-C5 : la console des challenges ET les niveaux 2027. */
export const explicationsActives = (): boolean =>
  challengesConsoleActifs() && challengesPaliersActifs();

export const SELECTION_CHALLENGE = {
  id: true,
  titre: true,
  statut: true,
  archiveAt: true,
  debutLe: true,
  finLe: true,
  paiementJusquAu: true,
  seuil: true,
  primeHtCents: true,
  reglement: true,
  reglementSha256: true,
  publieAt: true,
  niveau: true,
  version: true,
} as const;

export interface ChallengeLu {
  id: string;
  titre: string;
  statut: string;
  archiveAt: Date | null;
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  seuil: number;
  primeHtCents: number;
  reglement: string;
  reglementSha256: string | null;
  publieAt: Date | null;
  niveau: string | null;
  version: number | null;
}

const jour = (d: Date): string => d.toISOString().slice(0, 10);

/** La période et les conditions du règlement ; `null` : la condition de prix ne se lit pas. */
export function periodeDuChallenge(c: ChallengeLu, seuil: number) {
  const prix = lireConditionDePrix(c.reglement);
  const regle = prix.etat === "aucune" ? null : prixMinimumJourneeCents();
  if (prix.etat !== "aucune" && !(prix.etat === "minimum" && regle === prix.cents)) return null;
  return {
    debutLe: jour(c.debutLe),
    finLe: finEffective({
      debutLe: jour(c.debutLe),
      finLe: jour(c.finLe),
      statut: c.statut,
      archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
    }),
    paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
    seuil,
    prixMinimumCents: regle,
    excluAutoAchat: reglementExclutLAutoAchat(c.reglement),
    excluVentesAxion: reglementExclutVentesAxion(c.reglement),
  };
}

/** Les Journées telles que le constat les voit, origine des ventes comprise. */
export async function lireVentesDuChallenge(
  c: ChallengeLu,
): Promise<{ lues: JourneeLue[]; nonReconnues: JourneeNonReconnue[] }> {
  const { lues, nonReconnues } = await lireJournees(reglementExclutLAutoAchat(c.reglement));
  return { lues: await marquerVentesAxion(lues), nonReconnues };
}

export interface LigneSimulation {
  apporteurId: string;
  nbJournees: number;
  /** Niveau atteint (1 = le plus bas). */
  palierRang: number;
  /** Montant TOTAL de ce niveau, en centimes HT. */
  montantHtCents: number;
  atteintLe: string;
  /** Statut de la prime déjà enregistrée ; `null` : aucune. */
  primeStatut: string | null;
  /**
   * Ce que le constat mettrait « à valider » : tout le niveau pour une prime pas encore décidée, la seule
   * différence pour une prime validée (complément), 0 sinon.
   */
  aValiderHtCents: number;
  /** Une autre prime du même niveau couvre déjà cette période : la base refuserait celle-ci. */
  autrePrimeSurLaPeriode: boolean;
}

/** Le constat créerait-il des primes à cette date ? Avant la fin, et en brouillon, c'est une projection. */
export type EtatCreation =
  "ouverte" | "non_publie" | "periode_en_cours" | "fermee" | "sans_date_limite";

export type ResultatSimulation =
  | {
      ok: true;
      lignes: LigneSimulation[];
      /** Somme de `aValiderHtCents`. */
      totalHtCents: number;
      creation: EtatCreation;
    }
  | {
      ok: false;
      code: "eteint" | "inconnu" | "presentation" | "paliers" | "prix_minimum" | "source";
    };

/** Les niveaux du constat ; un challenge d'avant les niveaux en reçoit un seul (sans l'écrire ici). */
async function paliersDuChallenge(c: ChallengeLu): Promise<readonly Palier[] | null> {
  const lignes = await prisma.challengePalier.findMany({
    where: { challengeId: { in: [c.id] } },
    select: { challengeId: true },
  });
  if (lignes.length === 0 && c.version == null && c.niveau == null)
    return [{ marche: 1, seuil: c.seuil, montantHtCents: c.primeHtCents }];
  return (await lirePaliers([c])).get(c.id) ?? null;
}

function etatDeCreation(c: ChallengeLu, aujourdhui: string): EtatCreation {
  const finLe = jour(c.finLe);
  const constatable = challengeConstatable({
    debutLe: jour(c.debutLe),
    finLe,
    statut: c.statut,
    archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
  });
  if (!constatable) return "non_publie";
  if (c.paiementJusquAu === null) return "sans_date_limite";
  if (aujourdhui <= finLe) return "periode_en_cours";
  return fenetreDeCreation({ finLe, paiementJusquAu: jour(c.paiementJusquAu) }, aujourdhui)
    ? "ouverte"
    : "fermee";
}

type PrimeEnBase = Awaited<ReturnType<typeof prisma.challengePrime.findMany>>[number];

/** Le complément que le constat mettrait à valider sur une prime validée (mêmes refus que lui), sinon 0. */
async function complementDu(
  prime: PrimeEnBase,
  paliers: readonly Palier[],
  preuves: Parameters<typeof paliersCouverts>[1],
): Promise<number> {
  if (!prime.commissionId) return 0;
  const commission = await prisma.commissionApporteur.findUnique({
    where: { id: prime.commissionId },
    select: { statut: true },
  });
  if (!commission || STATUTS_COMMISSION_ETEINTE.includes(commission.statut)) return 0;
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: prime.apporteurId },
    select: { signeParSocieteAt: true, resilieAt: true, effaceLe: true },
  });
  const du = paliersCouverts(paliers, preuves, fiche ?? undefined).at(-1)?.palier;
  if (!du) return 0;
  const versements = await prisma.challengePrimeVersement.findMany({
    where: { primeId: prime.id },
  });
  const existant = versements.find((v) => v.palierRang === du.marche);
  if (existant?.statut !== "a_valider") {
    const rouvrable =
      existant?.statut === "refusee" &&
      existant.motif === MOTIF_COMPLEMENT_RETIRE &&
      existant.decideePar === null;
    if (existant && !rouvrable) return 0;
    if (
      fiche?.effaceLe ||
      (prime.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD) ||
      versements.some((v) => v.motif === MOTIF_EFFACEMENT_RGPD)
    )
      return 0;
  }
  return Math.max(0, du.montantHtCents - (await dejaEngageCents(prisma, prime)));
}

/** Les personnes qui ont déjà une prime du même niveau, sur une période qui recouvre celle-ci. */
async function dejaPrimesSurLaPeriode(
  c: ChallengeLu,
  apporteurIds: readonly string[],
): Promise<Set<string>> {
  if (apporteurIds.length === 0) return new Set();
  const autres = await prisma.challengePrime.findMany({
    where: { apporteurId: { in: [...apporteurIds] }, statut: { not: "refusee" } },
    select: { apporteurId: true, challengeId: true },
  });
  const ids = [...new Set(autres.map((p) => p.challengeId))].filter((id) => id !== c.id);
  if (ids.length === 0) return new Set();
  const challenges = await prisma.challengeApporteur.findMany({
    where: { id: { in: ids } },
    select: { id: true, debutLe: true, finLe: true, niveau: true },
  });
  const genants = new Set(
    challenges
      .filter(
        (x) =>
          niveauDe(x) === niveauDe(c) &&
          periodesSeChevauchent(
            { debutLe: jour(x.debutLe), finLe: jour(x.finLe) },
            { debutLe: jour(c.debutLe), finLe: jour(c.finLe) },
          ),
      )
      .map((x) => x.id),
  );
  return new Set(autres.filter((p) => genants.has(p.challengeId)).map((p) => p.apporteurId));
}

/**
 * « Qui toucherait quoi » si le constat passait à cette date. Dossiers d'essai exclus. Les conditions vues au
 * seul moment de la validation (contrat, rapport remis, litige) ne sont pas regardées ici.
 */
export async function simulerChallenge(
  challengeId: string,
  maintenant: Date = new Date(),
): Promise<ResultatSimulation> {
  if (!explicationsActives()) return { ok: false, code: "eteint" };
  if (!estUuid(challengeId)) return { ok: false, code: "inconnu" };
  const c: ChallengeLu | null = await prisma.challengeApporteur.findUnique({
    where: { id: challengeId },
    select: SELECTION_CHALLENGE,
  });
  if (!c) return { ok: false, code: "inconnu" };
  if (niveauDe(c) === "cooptation") return { ok: false, code: "presentation" };
  const paliers = await paliersDuChallenge(c);
  if (!paliers) return { ok: false, code: "paliers" };
  const periode = periodeDuChallenge(c, paliers[0]!.seuil);
  if (!periode) return { ok: false, code: "prix_minimum" };
  let lues: JourneeLue[];
  try {
    ({ lues } = await lireVentesDuChallenge(c));
  } catch (err) {
    signalerErreurReseau("challenges : simulation d'un challenge", err);
    return { ok: false, code: "source" };
  }
  const comptes = [...compterParApporteur(lues, periode)].filter(([, r]) =>
    seuilAtteint(r.nbJournees, periode.seuil),
  );
  const essais = await idsDossiersEssai(comptes.map(([id]) => id));
  const primes = await prisma.challengePrime.findMany({ where: { challengeId: c.id } });
  const creation = etatDeCreation(c, jourParisDe(maintenant));
  const occupes = await dejaPrimesSurLaPeriode(
    c,
    comptes.map(([id]) => id).filter((id) => !primes.some((p) => p.apporteurId === id)),
  );
  const lignes: LigneSimulation[] = [];
  let totalHtCents = 0;
  for (const [apporteurId, r] of comptes) {
    const du = essais.has(apporteurId) ? null : palierDu(paliers, r);
    if (!du) continue;
    const prime = primes.find((p) => p.apporteurId === apporteurId);
    const autrePrimeSurLaPeriode = !prime && occupes.has(apporteurId);
    const sansCreation = creation === "fermee" || creation === "sans_date_limite";
    let aValiderHtCents = 0;
    if (prime?.statut === "validee")
      aValiderHtCents = c.paiementJusquAu ? await complementDu(prime, paliers, r.preuves) : 0;
    else if (prime?.statut === "a_valider") aValiderHtCents = du.palier.montantHtCents;
    else if (
      !sansCreation &&
      !autrePrimeSurLaPeriode &&
      (!prime ||
        (prime.statut === "refusee" && prime.motif === MOTIF_REFUS_RECOMPTE && !prime.decideePar))
    )
      aValiderHtCents = du.palier.montantHtCents;
    totalHtCents += aValiderHtCents;
    lignes.push({
      apporteurId,
      nbJournees: r.nbJournees,
      palierRang: du.palier.marche,
      montantHtCents: du.palier.montantHtCents,
      atteintLe: du.atteintLe,
      primeStatut: prime?.statut ?? null,
      aValiderHtCents,
      autrePrimeSurLaPeriode,
    });
  }
  lignes.sort((a, b) => a.apporteurId.localeCompare(b.apporteurId));
  return { ok: true, lignes, totalHtCents, creation };
}
