/**
 * Challenges d'apporteurs — SIMULATION « qui toucherait quoi » (lot 5-C5). Lecture seule : rien n'est
 * écrit, aucune alerte, aucun e-mail.
 *
 * Aucun calcul de prime n'est refait ici : les Journées sont lues par `lireJournees`, partagées entre
 * challenges par `repartirEntreChallenges`, comptées par `compteDuChallenge` (décisions à la main,
 * fenêtre de chacun, suspension, primes rétablies) et les niveaux lus par `palierDu` : les fonctions du
 * constat. Des tests comparent les deux montants.
 *
 * `simulerChallenge` rend les lignes de TOUS les apporteurs : CONSOLE seulement, jamais importé par
 * `src/app/apporteur/**` (un test le garde). Aucun contrôle d'accès ici : la page ou l'action qui
 * appelle vérifie la session administrateur.
 */
import { estUuid } from "@/lib/alertes/cible-id";
import { prisma } from "@/lib/prisma";

import {
  avoirSurAutrePrestation,
  compteDuChallenge,
  lireJournees,
  lireVentes,
  niveauxPubliesIntacts,
  produitsDuConstat,
  recompterPrime,
  reglesDuConstat,
  repartirEntreChallenges,
  sansFormationsNonConfirmees,
  type JourneeLue,
  type JourneeNonReconnue,
  type RecomptePrime,
} from "./challenge-constat";
import { creationCarteOuverte, naitAuFranchissement } from "./challenge-carte-annee";
import {
  lirePaliers,
  niveauDe,
  niveauxDeLaPersonne,
  palierDu,
  paliersCouverts,
  type Palier,
} from "./challenge-paliers";
import { lirePrimeCompriseDe, primeComprisePertinente } from "./challenge-prime-comprise";
import {
  challengeConstatable,
  dernierJourDeCreation,
  derniereFenetre,
  estPrimeCompriseLue,
  estPrimeRetablie,
  fenetreDeCreation,
  finEffective,
  jourParisDe,
  lireConditionDePrix,
  lirePrimeComprise,
  periodesSeChevauchent,
  reglementExclutLAutoAchat,
  reglementExclutVentesAxion,
  seuilAtteint,
  MOTIF_REFUS_RECOMPTE,
  type Fenetre,
} from "./challenge-regles";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { marquerVentesAxion } from "./origine-vente";
import { preuvesSousContrat, recompteDeLaPrimeValidee } from "./prime-contrat-commande";
import { signalerErreurReseau } from "./signaler";
import {
  dejaEngageCents,
  MOTIF_COMPLEMENT_RETIRE,
  MOTIF_EFFACEMENT_RGPD,
  niveauxSurs,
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
  prixNetMinimumCents: true,
  produit: true,
  produitsEligibles: true,
  suspenduLe: true,
  dureeIndividuelleJours: true,
  departAuPlusTotLe: true,
  entrantsDepuis: true,
  entrantsJusquAu: true,
  reserveApresId: true,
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
  prixNetMinimumCents: number | null;
  produit: string;
  produitsEligibles: unknown;
  suspenduLe: Date | null;
  dureeIndividuelleJours?: number | null;
  departAuPlusTotLe?: Date | null;
  entrantsDepuis?: Date | null;
  entrantsJusquAu?: Date | null;
  reserveApresId: string | null;
}

const jour = (d: Date): string => d.toISOString().slice(0, 10);

/** La période et les conditions du règlement ; `null` : le prix ou la liste des produits ne se lit pas. */
export function periodeDuChallenge(c: ChallengeLu, seuil: number) {
  const prix = lireConditionDePrix(c.reglement);
  const regle =
    prix.etat === "aucune" ? null : (c.prixNetMinimumCents ?? prixMinimumJourneeCents());
  if (prix.etat !== "aucune" && !(prix.etat === "minimum" && regle === prix.cents)) return null;
  const produits = produitsDuConstat(c, challengesPaliersActifs());
  if (!produits) return null;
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
    produits,
  };
}

/** Les Journées telles que le constat les voit, origine des ventes comprise. */
export async function lireVentesDuChallenge(
  c: ChallengeLu,
): Promise<{ lues: JourneeLue[]; nonReconnues: JourneeNonReconnue[] }> {
  const { lues, nonReconnues } = await lireJournees(
    reglementExclutLAutoAchat(c.reglement),
    produitsDuConstat(c, challengesPaliersActifs())?.includes("formation") ?? false,
  );
  return { lues: await sansFormationsNonConfirmees(await marquerVentesAxion(lues)), nonReconnues };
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
      code:
        "eteint" | "inconnu" | "presentation" | "paliers" | "prix_minimum" | "produits" | "source";
    };

/** Les niveaux du constat ; un challenge d'avant les niveaux en reçoit un seul (sans l'écrire ici). */
async function paliersDuChallenge(c: ChallengeLu): Promise<readonly Palier[] | null> {
  const lignes = await prisma.challengePalier.findMany({
    where: { challengeId: { in: [c.id] } },
    select: { challengeId: true },
  });
  if (lignes.length === 0 && c.version == null && c.niveau == null)
    return [{ marche: 1, seuil: c.seuil, montantHtCents: c.primeHtCents }];
  const paliers = (await lirePaliers([c])).get(c.id) ?? null;
  // Un brouillon n'a pas encore d'empreinte : la simulation reste une projection.
  if (!paliers || (c.statut !== "publie" && c.statut !== "archive")) return paliers;
  if (c.version == null && c.niveau == null && paliers.length <= 1) return paliers;
  return (await niveauxDeLaPublication(c.id, paliers)) ? paliers : null;
}

/** Les niveaux sont-ils ceux de l'empreinte posée à la publication ? Même contrôle que le constat. */
async function niveauxDeLaPublication(id: string, paliers: readonly Palier[]): Promise<boolean> {
  const f = await prisma.challengeApporteur.findUnique({ where: { id } });
  return !!f && niveauxPubliesIntacts(f, paliers);
}

/**
 * Les ventes, les niveaux et le partage entre challenges, lus comme le constat les lit. Le challenge
 * simulé y entre même en brouillon (projection).
 */
async function lireLeReseau(
  c: ChallengeLu,
  paliersDeC: readonly Palier[],
  aujourdhui: string,
): Promise<{
  lues: JourneeLue[];
  signatures: Map<string, string | null>;
  prises: Map<string, Map<string, Map<string, number>>>;
}> {
  const publies: ChallengeLu[] = await prisma.challengeApporteur.findMany({
    where: { statut: { in: ["publie", "archive"] }, publieAt: { not: null } },
    select: SELECTION_CHALLENGE,
  });
  const autres = publies.filter(
    (x) =>
      x.id !== c.id &&
      niveauDe(x) !== "cooptation" &&
      challengeConstatable({
        debutLe: jour(x.debutLe),
        finLe: jour(x.finLe),
        statut: x.statut,
        archiveJour: x.archiveAt ? jourParisDe(x.archiveAt) : null,
      }),
  );
  const tous = [c, ...autres];
  const paliersDe = new Map<string, readonly Palier[] | null>([[c.id, paliersDeC]]);
  for (const x of autres) paliersDe.set(x.id, await paliersDuChallenge(x));
  const { lues } = await lireJournees(
    tous.some((x) => reglementExclutLAutoAchat(x.reglement)),
    tous.some((x) => produitsDuConstat(x, true)?.includes("formation")),
  );
  const marquees = await sansFormationsNonConfirmees(await marquerVentesAxion(lues));
  const signatures = new Map<string, string | null>();
  const prises = await repartirEntreChallenges(tous, marquees, signatures, aujourdhui, paliersDe);
  return { lues: marquees, signatures, prises };
}

function etatDeCreation(c: ChallengeLu, aujourdhui: string): EtatCreation {
  const finLe = jour(c.finLe);
  const constatable = challengeConstatable({
    debutLe: jour(c.debutLe),
    finLe,
    statut: c.statut,
    archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
  });
  if (!constatable || c.publieAt === null) return "non_publie";
  if (c.paiementJusquAu === null) return "sans_date_limite";
  if (aujourdhui <= finLe) return "periode_en_cours";
  // Fenêtres individuelles : la création reste ouverte tant que la plus tardive l'est.
  return fenetreDeCreation(derniereFenetre(reglesDuConstat(c, true)), aujourdhui)
    ? "ouverte"
    : "fermee";
}

type PrimeEnBase = Awaited<ReturnType<typeof prisma.challengePrime.findMany>>[number];

/**
 * Prime rétablie par une personne : l'avoir d'une commande mixte est porté sur l'autre prestation, comme
 * au constat.
 */
export function ventesDesRetablies(
  lues: readonly JourneeLue[],
  primes: ReadonlyArray<{ apporteurId: string; motif: string | null }>,
): JourneeLue[] {
  const ids = new Set(primes.filter((p) => estPrimeRetablie(p.motif)).map((p) => p.apporteurId));
  return lues.map((l) => (ids.has(l.apporteurId) ? avoirSurAutrePrestation(l) : l));
}

/**
 * Les niveaux d'UNE personne, comme le constat les lit (prime du mois comprise, attente comprise), sans son
 * alerte. Sans les phrases au règlement : les niveaux publiés, sans aucune lecture.
 */
async function niveauxSimules(
  c: ChallengeLu,
  publies: readonly Palier[],
  apporteurId: string,
  prime: PrimeEnBase | undefined,
  nbJournees: number,
  aujourdhui: string,
  ventes: () => ReturnType<typeof lireVentes>,
): Promise<{ pourVerser: readonly Palier[]; comprise: boolean }> {
  const publie = { pourVerser: publies, comprise: false };
  const lue = lirePrimeComprise(c.reglement);
  if (niveauDe(c) !== "demarrage" || (!estPrimeCompriseLue(lue) && lue.etat === "aucune"))
    return publie;
  const versements = prime
    ? await prisma.challengePrimeVersement.findMany({
        where: { primeId: prime.id },
        select: { palierRang: true },
      })
    : [];
  const rangs = [prime?.palierRang, ...versements.map((v) => v.palierRang)].filter(
    (r): r is number => typeof r === "number",
  );
  if (!primeComprisePertinente(c, publies, nbJournees, rangs)) return publie;
  const comprise = await lirePrimeCompriseDe({
    challenge: c,
    apporteurId,
    aujourdhui,
    recompter: recompterPrime,
    ventes,
  });
  const surs = comprise.etat === "illisible" ? niveauxSurs(c.reglement, publies) : null;
  return {
    pourVerser: niveauxDeLaPersonne(publies, comprise, surs).pourVerser,
    comprise: true,
  };
}

/** Le complément que le constat mettrait à valider sur une prime validée ou à reprendre (mêmes refus que lui), sinon 0. */
async function complementDu(
  prime: PrimeEnBase,
  paliers: readonly Palier[],
  brut: RecomptePrime,
  reglement: string,
  /** Le premier seuil publié : les niveaux de la personne peuvent ne pas en avoir. */
  seuil: number,
): Promise<number> {
  // Créée à la main ou montant corrigé : le constat ne crée aucun complément.
  if (!prime.commissionId || prime.creeePar || prime.montantCorrigeHtCents != null) return 0;
  const commission = await prisma.commissionApporteur.findUnique({
    where: { id: prime.commissionId },
    select: { statut: true },
  });
  if (!commission || STATUTS_COMMISSION_ETEINTE.includes(commission.statut)) return 0;
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: prime.apporteurId },
    select: { signeParSocieteAt: true, resilieAt: true, effaceLe: true },
  });
  if (!fiche) return 0;
  // Les deux mêmes lectures que le constat : le compte sous contrat, puis les preuves et le contrat regardés.
  const recompte = await recompteDeLaPrimeValidee(brut, prime.apporteurId, reglement, seuil);
  const vu = await preuvesSousContrat(recompte, fiche, reglement, seuil);
  const du = paliersCouverts(paliers, vu.preuves, vu.contrat).at(-1)?.palier;
  if (!du) return 0;
  const versements = await prisma.challengePrimeVersement.findMany({
    where: { primeId: prime.id },
  });
  const existant = versements.find((v) => v.palierRang === du.marche);
  if (existant?.statut !== "a_valider") {
    const rouvrable =
      existant?.motif === MOTIF_COMPLEMENT_RETIRE &&
      (existant.statut === "reprise" ||
        (existant.statut === "refusee" && existant.decideePar === null));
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
  if (!produitsDuConstat(c, true)) return { ok: false, code: "produits" };
  const periode = periodeDuChallenge(c, paliers[0]!.seuil);
  if (!periode) return { ok: false, code: "prix_minimum" };
  const aujourdhui = jourParisDe(maintenant);
  let primes: PrimeEnBase[];
  let compte: Awaited<ReturnType<typeof compteDuChallenge>>;
  try {
    const reseau = await lireLeReseau(c, paliers, aujourdhui);
    primes = await prisma.challengePrime.findMany({ where: { challengeId: c.id } });
    compte = await compteDuChallenge(c, {
      lues: reseau.lues,
      paliersActifs: true,
      seuil: periode.seuil,
      prixMinimumCents: periode.prixMinimumCents,
      illisible: false,
      produits: periode.produits,
      prises: reseau.prises.get(c.id) ?? new Map(),
      signatures: reseau.signatures,
      existantes: primes,
    });
  } catch (err) {
    signalerErreurReseau("challenges : simulation d'un challenge", err);
    return { ok: false, code: "source" };
  }
  const comptes = [...compte.comptes].filter(([, r]) => seuilAtteint(r.nbJournees, periode.seuil));
  const carte = naitAuFranchissement(c);
  /** La fenêtre de création de CETTE personne est passée : le constat ne créerait plus rien. */
  const creationPassee = (f: Fenetre | null): boolean =>
    !f ||
    c.paiementJusquAu === null ||
    (carte
      ? aujourdhui > f.debutLe && !creationCarteOuverte(f, aujourdhui)
      : aujourdhui > dernierJourDeCreation(f));
  const aLaMain = primes.filter((p) => p.creeePar);
  const essais = await idsDossiersEssai([
    ...new Set([...comptes.map(([id]) => id), ...aLaMain.map((p) => p.apporteurId)]),
  ]);
  const creation = etatDeCreation(c, aujourdhui);
  const occupes = await dejaPrimesSurLaPeriode(
    c,
    comptes.map(([id]) => id).filter((id) => !primes.some((p) => p.apporteurId === id)),
  );
  const lignes: LigneSimulation[] = [];
  let totalHtCents = 0;
  let lues: ReturnType<typeof lireVentes> | null = null;
  const ventes = () => (lues ??= lireVentes(true, true, true));
  // Créées à la main : le constat n'y touche pas. Leur ligne vient de la prime, même hors période ou sous le seuil.
  for (const p of aLaMain) {
    if (essais.has(p.apporteurId)) continue;
    const montantHtCents = p.montantCorrigeHtCents ?? p.montantHtCents ?? c.primeHtCents;
    const aValiderHtCents = p.statut === "a_valider" ? montantHtCents : 0;
    totalHtCents += aValiderHtCents;
    lignes.push({
      apporteurId: p.apporteurId,
      nbJournees: p.nbJournees,
      palierRang: p.palierRang ?? 1,
      montantHtCents,
      atteintLe: jour(p.atteintLe),
      primeStatut: p.statut,
      aValiderHtCents,
      autrePrimeSurLaPeriode: false,
    });
  }
  for (const [apporteurId, r] of comptes) {
    if (aLaMain.some((p) => p.apporteurId === apporteurId)) continue;
    if (essais.has(apporteurId)) continue;
    const prime = primes.find((p) => p.apporteurId === apporteurId);
    const personne = await niveauxSimules(
      c,
      paliers,
      apporteurId,
      prime,
      r.nbJournees,
      aujourdhui,
      ventes,
    );
    let du = palierDu(personne.pourVerser, r);
    // Aucun niveau à verser aujourd'hui : une prime à valider garde la somme que le constat lui a laissée.
    if (!du && personne.comprise && prime?.statut === "a_valider" && prime.montantHtCents !== null)
      du = {
        palier: {
          marche: prime.palierRang ?? 1,
          seuil: paliers[0]!.seuil,
          montantHtCents: prime.montantHtCents,
        },
        atteintLe: jour(prime.atteintLe),
      };
    if (!du) continue;
    const autrePrimeSurLaPeriode = !prime && occupes.has(apporteurId);
    const sansCreation = creationPassee(compte.fenetreDe(apporteurId));
    // Corrigée à la main : le constat ne réécrit pas son montant.
    const fige = prime?.montantCorrigeHtCents ?? null;
    let aValiderHtCents = 0;
    // « À reprendre » et compte remonté : le constat la remet « validée » et la complète au même passage.
    if (prime?.statut === "validee" || prime?.statut === "a_reprendre")
      aValiderHtCents = c.paiementJusquAu
        ? await complementDu(prime, personne.pourVerser, r, c.reglement, paliers[0]!.seuil)
        : 0;
    else if (prime?.statut === "a_valider") aValiderHtCents = fige ?? du.palier.montantHtCents;
    else if (
      !sansCreation &&
      !autrePrimeSurLaPeriode &&
      (!prime ||
        (prime.statut === "refusee" && prime.motif === MOTIF_REFUS_RECOMPTE && !prime.decideePar))
    )
      // Rouverte par le constat : une correction à la main reste.
      aValiderHtCents = fige ?? du.palier.montantHtCents;
    totalHtCents += aValiderHtCents;
    lignes.push({
      apporteurId,
      nbJournees: r.nbJournees,
      palierRang: du.palier.marche,
      montantHtCents: fige ?? du.palier.montantHtCents,
      atteintLe: du.atteintLe,
      primeStatut: prime?.statut ?? null,
      aValiderHtCents,
      autrePrimeSurLaPeriode,
    });
  }
  lignes.sort((a, b) => a.apporteurId.localeCompare(b.apporteurId));
  return { ok: true, lignes, totalHtCents, creation };
}
