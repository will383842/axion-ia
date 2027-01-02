/**
 * Challenges d'apporteurs — les données de « Pourquoi ce montant ? » pour UNE prime (lot 5-C5).
 * Lecture seule. Aucun prix de client ne sort d'ici : l'objet rendu est construit champ par champ.
 *
 * Les Journées COMPTÉES viennent de la photographie du constat (`preuves`) : ce qui a été retenu à
 * l'époque. Les Journées ÉCARTÉES ne sont pas photographiées : elles sont relues MAINTENANT, avec la
 * règle du constat (`recompterPrime` : décisions à la main comprises), et l'écart avec la photographie
 * est signalé.
 *
 * Deux portes :
 * - `expliquerPrime` : CONSOLE seulement (décision, auteur, motif libre). Aucun contrôle d'accès ici :
 *   la page ou l'action qui appelle vérifie la session administrateur avant tout appel.
 * - `expliquerPrimePourApporteur` : la seule que l'espace de l'apporteur peut appeler.
 */
import { estUuid } from "@/lib/alertes/cible-id";
import { prisma } from "@/lib/prisma";

import {
  acquisesALaSuspension,
  journeesTenuesAilleurs,
  recompterPrime,
  type JourneeLue,
  type PreuveJournee,
} from "./challenge-constat";
import { lirePaliersDeLaVersion, niveauDe } from "./challenge-paliers";
import { chargerReferences, premiersJoursDeLaPersonne } from "./challenge-periode-personne";
import { recompteDeLaPrimeValidee } from "./prime-contrat-commande";
import {
  estPrimeRetablie,
  fenetreDeLaPrime,
  fenetreIndividuelle,
  jourParisDe,
  journeesAuPrixMinimum,
  reglementExclutLAutoAchat,
  reglementExclutToutDecompte,
  reglesFenetreDe,
  reunirFenetres,
} from "./challenge-regles";
import {
  explicationsActives,
  lireVentesDuChallenge,
  periodeDuChallenge,
  SELECTION_CHALLENGE,
  ventesDesRetablies,
  type ChallengeLu,
} from "./challenge-simulation";
import { OBJET_HISTORIQUE_ORIGINE, type OrigineVente } from "./origine-vente";
import { PREFIXE_PALIER_COMPLEMENT } from "./commandes";
import {
  ACTIVITE_PRIME_CHALLENGE,
  commissionsDeLaPrime,
  primeCompriseEnregistree,
} from "./prime-challenge";
import { analyserLignesJourneeIa } from "./regles";
import { PREFIXE_PALIER_REPRISE } from "./resiliation";
import { signalerErreurReseau } from "./signaler";

/** Les ventes écartées pour leur seule date ne sont montrées que près de la période. */
export const JOURS_AUTOUR_DE_LA_PERIODE = 31;

export type MotifEcart =
  | "hors_periode"
  | "pendant_premiers_pas"
  | "auto_achat"
  | "trouvee_par_axion"
  | "prix_sous_minimum"
  | "prix_illisible"
  | "remboursee"
  | "remboursee_en_partie"
  | "commission_annulee"
  | "pas_payee"
  | "payee_trop_tard"
  | "apres_suspension"
  | "case_non_cochee"
  | "sans_devis"
  | "ecartee_a_la_main"
  | "hors_contrat";

export interface OrigineExpliquee {
  origine: OrigineVente;
  /** Faux : aucune personne ne l'a posée ni confirmée. */
  confirmeeParUnePersonne: boolean;
  poseePar: string | null;
  poseeLe: Date | null;
}

export interface JourneeComptee {
  factureId: string;
  numero: string;
  jourFacture: string;
  journees: number;
  journeesDevis: number | null;
  payeeLe: string | null;
  /** Origine telle qu'elle est enregistrée aujourd'hui. */
  origine: OrigineExpliquee;
}

export interface JourneeEcartee {
  factureId: string;
  numero: string | null;
  jourFacture: string;
  journees: number | null;
  payeeLe: string | null;
  motif: MotifEcart;
  /** Vrai : elle est dans la photographie du constat. Comptée à l'époque, elle ne l'est plus. */
  etaitComptee: boolean;
}

/** Une Journée comptée ou écartée à la main (lot 5-D12). Le motif et l'auteur restent à la console. */
export interface DecisionManuelle {
  factureId: string;
  numero: string | null;
  decision: "compter" | "ecarter";
  /** Nombre de Journées visées ; `null` : toutes. */
  journees: number | null;
  motif: string;
  par: string;
  le: Date;
}

export interface ExplicationPrime {
  primeId: string;
  apporteurId: string;
  statut: string;
  /** Prime saisie à la main : elle ne découle d'aucun compte. */
  manuelle: boolean;
  /** Le règlement exclut tout décompte : aucun nombre de Journées ne doit être montré à l'apporteur. */
  decompteInterdit: boolean;
  challenge: { id: string; titre: string; debutLe: Date; finLe: Date };
  palier: { marche: number; seuil: number; montantHtCents: number } | null;
  montantHtCents: number;
  /** La prime d'un challenge du mois comprise dans ce niveau ; absent : aucune. */
  primeComprise?: { mois: string; primeHtCents: number };
  nbJournees: number;
  atteintLe: Date;
  regle: {
    version: number;
    empreinte: string | null;
    publieLe: Date | null;
    paiementJusquAu: Date | null;
  };
  comptees: JourneeComptee[];
  /** `null` : la relecture d'aujourd'hui n'a pas pu se faire (source manquante ou règle illisible). */
  comparaison: {
    ecartees: JourneeEcartee[];
    /** Comptées aujourd'hui, absentes de la photographie (ce qui fonde un complément à valider). */
    nouvelles: Array<Omit<JourneeEcartee, "motif" | "etaitComptee">>;
    nbJourneesAujourdhui: number;
    /** Vrai si le compte d'aujourd'hui diffère de la photographie. */
    ecart: boolean;
  } | null;
  decision: { par: string | null; le: Date | null; motif: string | null };
  decisionsJournees: DecisionManuelle[];
  /** Montant corrigé à la main ; `null` : le montant vient du constat. */
  correction: {
    montantHtCents: number;
    code: string | null;
    motif: string | null;
    par: string | null;
    le: Date | null;
  } | null;
  versements: Array<{
    palierRang: number;
    montantHtCents: number;
    statut: string;
    decideeLe: Date | null;
  }>;
  commissions: Array<{
    id: string;
    montantHtCents: number | null;
    statut: string;
    suspendue: boolean;
    autofactureNumero: string | null;
    verseeLe: Date | null;
  }>;
}

export type ResultatExplication =
  | { ok: true; explication: ExplicationPrime }
  | { ok: false; code: "eteint" | "inconnue" | "presentation" };

export type LectureDesVentes = typeof lireVentesDuChallenge;

/** Une page qui explique plusieurs primes lit les ventes UNE fois (la lecture porte sur tout le réseau). */
export function lectureDesVentesPartagee(): LectureDesVentes {
  const lectures = new Map<boolean, ReturnType<LectureDesVentes>>();
  return (c) => {
    const avecAutoAchat = reglementExclutLAutoAchat(c.reglement);
    const lecture = lectures.get(avecAutoAchat) ?? lireVentesDuChallenge(c);
    lectures.set(avecAutoAchat, lecture);
    return lecture;
  };
}

type Reperes = { factureId: string; factureCleId?: string };
/** Même commande ? Une preuve ancienne n'a que `factureId`. */
const memeJournee = (a: Reperes, b: Reperes): boolean =>
  a.factureCleId && b.factureCleId
    ? a.factureCleId === b.factureCleId
    : a.factureId === b.factureId;

const cle = (p: { factureId: string; factureCleId?: string }): string =>
  p.factureCleId ?? p.factureId;

const decale = (j: string, n: number): string => {
  const d = new Date(`${j}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

type Periode = NonNullable<ReturnType<typeof periodeDuChallenge>>;

/** Pourquoi le compte n'a pas retenu cette Journée. L'ordre ne change que le motif affiché. */
function motifDe(l: JourneeLue, p: Periode): MotifEcart {
  if (l.jourFacture < p.debutLe || l.jourFacture > p.finLe) return "hors_periode";
  if (p.excluAutoAchat && l.autoAchat) return "auto_achat";
  if (p.excluVentesAxion && l.origineAxion) return "trouvee_par_axion";
  if (p.prixMinimumCents !== null) {
    const net = l.netJourneesCents === undefined ? l.netHtCents : l.netJourneesCents;
    if (l.netHtCents <= 0) return "remboursee";
    if (net === null) return "prix_illisible";
    const n = l.journeesDevis ?? l.journees;
    if (journeesAuPrixMinimum(n, net, p.prixMinimumCents) === 0)
      // Vendue au prix, puis passée dessous par un avoir : ce n'est pas le prix de vente qui est en cause.
      return journeesAuPrixMinimum(n, l.brutJourneesCents ?? 0, p.prixMinimumCents) > 0
        ? "remboursee_en_partie"
        : "prix_sous_minimum";
  } else if (l.netHtCents <= 0) return "remboursee";
  else if (l.journees < 1) return "remboursee_en_partie";
  return l.payeeIntegralementLe === null ? "pas_payee" : "payee_trop_tard";
}

/** L'origine enregistrée de chaque vente comptée (la commande entière : toutes ses factures). */
async function originesDe(ids: string[]): Promise<Map<string, OrigineExpliquee>> {
  const sansLigne: OrigineExpliquee = {
    origine: "trouvee_par_apporteur",
    confirmeeParUnePersonne: false,
    poseePar: null,
    poseeLe: null,
  };
  const out = new Map(ids.map((id) => [id, sansLigne]));
  if (ids.length === 0) return out;
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: ids } },
    select: { id: true, devisId: true },
  });
  const devisIds = [...new Set(factures.map((f) => f.devisId).filter((d): d is string => !!d))];
  const soeurs = devisIds.length
    ? await prisma.factureFormation.findMany({
        where: { devisId: { in: devisIds } },
        select: { id: true, devisId: true },
      })
    : [];
  const lignes = await prisma.venteOrigine.findMany({
    where: { factureId: { in: [...new Set([...ids, ...soeurs.map((f) => f.id)])] } },
    select: { factureId: true, origine: true, poseePar: true, poseeLe: true },
  });
  if (lignes.length === 0) return out;
  const ecritures = await prisma.challengeHistorique.findMany({
    where: {
      objetType: OBJET_HISTORIQUE_ORIGINE,
      objetId: { in: lignes.map((l) => l.factureId) },
    },
    select: { objetId: true, motif: true },
  });
  const parUnePersonne = new Set(
    ecritures.filter((h) => h.motif !== "reprise").map((h) => h.objetId),
  );
  for (const id of ids) {
    const devisId = factures.find((f) => f.id === id)?.devisId;
    const commande = new Set([
      id,
      ...soeurs.filter((f) => devisId && f.devisId === devisId).map((f) => f.id),
    ]);
    const siennes = lignes.filter((l) => commande.has(l.factureId));
    const l = siennes.find((x) => x.origine === "trouvee_par_axion") ?? siennes[0];
    if (l)
      out.set(id, {
        origine: l.origine as OrigineVente,
        confirmeeParUnePersonne: siennes.some((x) => parUnePersonne.has(x.factureId)),
        poseePar: l.poseePar,
        poseeLe: l.poseeLe,
      });
  }
  return out;
}

/** Les Journées IA facturées pour cet apporteur que la lecture ne reconnaît pas. */
async function nonReconnuesDe(
  apporteurId: string,
  nonReconnues: ReadonlyArray<{ motif: MotifEcart; cibleId: string; jourFacture: string }>,
): Promise<Array<Omit<JourneeEcartee, "etaitComptee">>> {
  if (nonReconnues.length === 0) return [];
  const commissions = await prisma.commissionApporteur.findMany({
    where: { apporteurId, parrainage: false },
    select: { factureId: true },
  });
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: commissions.map((c) => c.factureId) } },
    select: { id: true, devisId: true, numero: true },
  });
  return nonReconnues.flatMap((n) => {
    const f = factures.find((x) =>
      n.motif === "sans_devis" ? x.id === n.cibleId : x.devisId === n.cibleId,
    );
    return f
      ? [
          {
            factureId: f.id,
            numero: f.numero,
            jourFacture: n.jourFacture,
            journees: null,
            payeeLe: null,
            motif: n.motif,
          },
        ]
      : [];
  });
}

/**
 * Les Journées dont la commission est annulée, reprise ou retenue : la lecture du constat ne les rend pas.
 * C'est l'état d'une vente remboursée en entier.
 */
async function annuleesDe(
  apporteurId: string,
  dejaLues: readonly JourneeLue[],
): Promise<Array<Omit<JourneeEcartee, "etaitComptee">>> {
  const commissions = (
    await prisma.commissionApporteur.findMany({
      where: {
        apporteurId,
        parrainage: false,
        activite: { not: ACTIVITE_PRIME_CHALLENGE },
        statut: { in: ["annulee", "retenue", "reprise"] },
      },
      select: { factureId: true, palier: true },
    })
  ).filter(
    (c) =>
      !(c.palier ?? "").startsWith(PREFIXE_PALIER_COMPLEMENT) &&
      !(c.palier ?? "").startsWith(PREFIXE_PALIER_REPRISE),
  );
  if (commissions.length === 0) return [];
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: commissions.map((c) => c.factureId) } },
    select: { id: true, devisId: true, numero: true, emiseAt: true },
  });
  const devis = await prisma.devis.findMany({
    where: { id: { in: factures.map((f) => f.devisId).filter((d): d is string => !!d) } },
    select: { id: true, lignes: true, journeeIa: true },
  });
  const lues = new Set(dejaLues.filter((l) => l.apporteurId === apporteurId).map(cle));
  return factures.flatMap((f) => {
    const d = devis.find((x) => x.id === f.devisId);
    const journees = d?.journeeIa ? analyserLignesJourneeIa(d.lignes).journees : 0;
    if (journees < 1 || !f.emiseAt || lues.has(f.id)) return [];
    return [
      {
        factureId: f.id,
        numero: f.numero,
        jourFacture: jourParisDe(f.emiseAt),
        journees,
        payeeLe: null,
        motif: "commission_annulee" as const,
      },
    ];
  });
}

/**
 * La période du challenge, élargie à la fenêtre propre de cette personne : celle du constat. « aucune » :
 * ce challenge ne lui est pas ouvert.
 */
async function periodeDeLaPersonne(
  c: ChallengeLu,
  prime: { apporteurId: string } & Parameters<typeof fenetreDeLaPrime>[0],
  commune: Periode,
): Promise<{
  periode: Periode | "aucune";
  premiersJours: ReturnType<typeof premiersJoursDeLaPersonne>;
}> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: prime.apporteurId },
    select: { signeParSocieteAt: true },
  });
  const signeLe = a?.signeParSocieteAt ? jourParisDe(a.signeParSocieteAt) : null;
  const [avecReference] = await chargerReferences([c]);
  const f = reunirFenetres(
    fenetreDeLaPrime(prime),
    fenetreIndividuelle(reglesFenetreDe(avecReference!), signeLe),
  );
  const premiersJours = premiersJoursDeLaPersonne(reglesFenetreDe(avecReference!), signeLe);
  if (!f) return { periode: "aucune", premiersJours };
  const arret = c.statut === "archive" && c.archiveAt ? jourParisDe(c.archiveAt) : null;
  const finLe = arret !== null && arret < f.finLe ? arret : f.finLe;
  return { periode: { ...commune, ...f, finLe }, premiersJours };
}

async function comparer(
  c: ChallengeLu,
  prime: { apporteurId: string; motif: string | null; statut: string } & Parameters<
    typeof fenetreDeLaPrime
  >[0],
  seuil: number,
  photo: readonly PreuveJournee[],
  nbPhoto: number,
  decisions: readonly DecisionManuelle[],
  lireVentes: LectureDesVentes,
): Promise<ExplicationPrime["comparaison"]> {
  const { apporteurId } = prime;
  const commune = periodeDuChallenge(c, seuil);
  if (!commune) return null;
  let periode: Periode;
  let droit = true;
  let premiersJours: ReturnType<typeof premiersJoursDeLaPersonne> = null;
  let tenues: ReadonlyMap<string, number>;
  let lu: Awaited<ReturnType<typeof lireVentesDuChallenge>>;
  let aujourdhui: Awaited<ReturnType<typeof recompterPrime>>;
  let sans: Awaited<ReturnType<typeof recompterPrime>>;
  let avantContrat: readonly PreuveJournee[];
  try {
    const brut = await lireVentes(c);
    // Le recompte du clic de la console : une seule définition du compte d'UNE prime.
    const recompter = (suspenduLe: Date | null) =>
      recompterPrime(
        { ...c, seuil, suspenduLe, fenetreEnregistree: fenetreDeLaPrime(prime) },
        apporteurId,
        estPrimeRetablie(prime.motif),
        async () => brut.lues,
      );
    aujourdhui = await recompter(c.suspenduLe);
    sans = c.suspenduLe ? await recompter(null) : aujourdhui;
    avantContrat = aujourdhui.preuves;
    // Prime validée : le même compte qu'au constat (contrat au jour de la commande).
    if (prime.statut === "validee" || prime.statut === "a_reprendre")
      aujourdhui = await recompteDeLaPrimeValidee(aujourdhui, apporteurId, c.reglement, seuil);
    lu = { ...brut, lues: ventesDesRetablies(brut.lues, [prime]) };
    // Sans période à elle, la période publiée ne sert qu'à choisir les ventes voisines à montrer.
    const laSienne = await periodeDeLaPersonne(c, prime, commune);
    droit = laSienne.periode !== "aucune";
    periode = laSienne.periode === "aucune" ? commune : laSienne.periode;
    premiersJours = laSienne.premiersJours;
    tenues = await journeesTenuesAilleurs(prisma, c, apporteurId);
  } catch (err) {
    signalerErreurReseau("challenges : relecture d'une prime pour l'expliquer", err);
    return null;
  }
  // Comptée sans la suspension : c'est elle qui l'écarte.
  const sansSuspension = new Set(sans.preuves.map(cle));
  // Comptée sans regarder le contrat : c'est lui qui l'écarte.
  const sansContrat = new Set(avantContrat.map(cle));
  const suspendues = new Set(acquisesALaSuspension(lu.lues, c.suspenduLe).map(cle));
  /** Écartée en entier par une personne. */
  const ecarteeALaMain = (l: JourneeLue): boolean =>
    decisions.some(
      (d) =>
        d.decision === "ecarter" &&
        (d.factureId === cle(l) || d.factureId === l.factureId) &&
        // Remboursée en partie : écarter ce qui reste écarte toute la commande (même règle qu'`appliquerDecisions`).
        (d.journees === null ||
          (l.netHtCents > 0 && d.journees >= Math.min(l.journees, l.journeesDevis ?? l.journees))),
    );
  const comptees = aujourdhui.preuves;
  const retenues = new Set(comptees.map(cle));
  const nouvelles = comptees.filter((r) => !photo.some((p) => memeJournee(p, r)));
  const proche = (j: string): boolean =>
    j >= decale(periode.debutLe, -JOURS_AUTOUR_DE_LA_PERIODE) &&
    j <= decale(periode.finLe, JOURS_AUTOUR_DE_LA_PERIODE);
  const photographiees = new Set(photo.map(cle));
  /** Comptée pour une AUTRE prime : ni « comptée depuis » ni « non comptée » ici. */
  const compteAilleurs = (l: JourneeLue): boolean =>
    tenues.has(l.factureId) && !photographiees.has(cle(l));
  /** Déjà comptée : elle garde le jour et le numéro de la photographie (une commande a plusieurs factures). */
  const commeALEpoque = <T extends Omit<JourneeEcartee, "etaitComptee">>(l: T) => {
    const p = photo.find((x) => cle(x) === l.factureId);
    return p
      ? { ...l, numero: p.numero, jourFacture: p.jourFacture, etaitComptee: true }
      : { ...l, etaitComptee: false };
  };
  const ecartees: JourneeEcartee[] = lu.lues
    .filter(
      (l) =>
        l.apporteurId === apporteurId &&
        !retenues.has(cle(l)) &&
        !compteAilleurs(l) &&
        proche(l.jourFacture),
    )
    .map((l) => ({
      factureId: l.factureId,
      numero: l.numero,
      jourFacture: l.jourFacture,
      journees: l.journeesDevis ?? l.journees,
      payeeLe: l.payeeIntegralementLe,
      motif: ecarteeALaMain(l)
        ? ("ecartee_a_la_main" as const)
        : !suspendues.has(cle(l)) && sansSuspension.has(cle(l))
          ? ("apres_suspension" as const)
          : sansContrat.has(cle(l))
            ? ("hors_contrat" as const)
            : motifDe(l, periode),
      etaitComptee: photographiees.has(cle(l)),
    }));
  ecartees.push(
    ...(await annuleesDe(apporteurId, lu.lues))
      .map(commeALEpoque)
      .filter((l) => l.etaitComptee || proche(l.jourFacture))
      .map((l) =>
        !l.etaitComptee &&
        (!droit || l.jourFacture < periode.debutLe || l.jourFacture > periode.finLe)
          ? { ...l, motif: "hors_periode" as const }
          : l,
      ),
    ...(
      await nonReconnuesDe(
        apporteurId,
        // Hors période, cocher la case n'y changerait rien : pas de motif trompeur (même règle que l'alerte).
        lu.nonReconnues.filter(
          (n) => n.jourFacture >= periode.debutLe && n.jourFacture <= periode.finLe,
        ),
      )
    ).map((l) => ({ ...l, etaitComptee: photographiees.has(l.factureId) })),
  );
  // Réservé : « hors période » entre son départ et son entrée veut dire facturée pendant « Premiers pas ».
  for (const [i, e] of ecartees.entries())
    if (
      e.motif === "hors_periode" &&
      premiersJours !== null &&
      e.jourFacture >= premiersJours.departLe &&
      e.jourFacture < premiersJours.entreeLe
    )
      ecartees[i] = { ...e, motif: "pendant_premiers_pas" };
  ecartees.sort(
    (a, b) => a.jourFacture.localeCompare(b.jourFacture) || a.factureId.localeCompare(b.factureId),
  );
  const nb = aujourdhui.nbJournees;
  return {
    ecartees,
    nouvelles: nouvelles.map((p) => ({
      factureId: p.factureId,
      numero: p.numero,
      jourFacture: p.jourFacture,
      journees: p.journees,
      payeeLe: p.payeeIntegralementLe,
    })),
    nbJourneesAujourdhui: nb,
    ecart: nb !== nbPhoto || comptees.length !== photo.length || nouvelles.length > 0,
  };
}

/** Les décisions à la main qui valent pour cette personne sur ce challenge. */
async function decisionsDe(
  c: ChallengeLu,
  apporteurId: string,
  photo: readonly PreuveJournee[],
  lireVentes: LectureDesVentes = lireVentesDuChallenge,
): Promise<DecisionManuelle[]> {
  const lignes = await prisma.challengeDecisionJournee.findMany({
    where: { challengeId: c.id, apporteurId, annuleeLe: null },
  });
  if (lignes.length === 0) return [];
  let lues: readonly JourneeLue[] = [];
  try {
    lues = (await lireVentes(c)).lues;
  } catch (err) {
    signalerErreurReseau("challenges : numéro d'une décision à la main", err);
  }
  return lignes.map((d) => ({
    factureId: d.factureId,
    numero:
      (
        photo.find((p) => p.factureId === d.factureId || cle(p) === d.factureId) ??
        lues.find((l) => l.factureId === d.factureId || cle(l) === d.factureId)
      )?.numero ?? null,
    decision: d.decision as DecisionManuelle["decision"],
    journees: d.journees,
    motif: d.motif,
    par: d.decideePar,
    le: d.decideeAt,
  }));
}

export async function expliquerPrime(
  primeId: string,
  options: { apporteurId?: string; lireVentes?: LectureDesVentes } = {},
): Promise<ResultatExplication> {
  if (!explicationsActives()) return { ok: false, code: "eteint" };
  // Une adresse modifiée répond « inconnue », pas une erreur de la base.
  if (!estUuid(primeId)) return { ok: false, code: "inconnue" };
  const prime = await prisma.challengePrime.findUnique({ where: { id: primeId } });
  // Une clé `apporteurId` présente mais vide ferme la porte : elle ne l'ouvre pas.
  if (!prime || ("apporteurId" in options && prime.apporteurId !== options.apporteurId))
    return { ok: false, code: "inconnue" };
  const c: ChallengeLu | null = await prisma.challengeApporteur.findUnique({
    where: { id: prime.challengeId },
    select: SELECTION_CHALLENGE,
  });
  if (!c) return { ok: false, code: "inconnue" };
  // Une prime de présentation d'un contact ne se compte pas en Journées.
  if (niveauDe(c) === "cooptation") return { ok: false, code: "presentation" };

  const version = prime.versionReglement ?? c.version ?? 1;
  const memeVersion = version === (c.version ?? 1);
  const paliers = await lirePaliersDeLaVersion(c.id, version);
  const palier = paliers?.find((p) => p.marche === prime.palierRang) ?? null;
  const photo = (Array.isArray(prime.preuves)
    ? prime.preuves
    : []) as unknown as readonly PreuveJournee[];
  const manuelle = !!prime.creeePar;
  // Des niveaux AJOUTÉS ne changent rien à la prime : le détail reste si les siens sont à l'identique.
  const courants = memeVersion ? paliers : await lirePaliersDeLaVersion(c.id, c.version ?? 1);
  const memesNiveaux =
    memeVersion ||
    (!!paliers &&
      !!courants &&
      paliers.every((p) =>
        courants.some(
          (q) =>
            q.marche === p.marche && q.seuil === p.seuil && q.montantHtCents === p.montantHtCents,
        ),
      ));
  const comprise =
    memesNiveaux && niveauDe(c) === "demarrage" && prime.montantCorrigeHtCents == null
      ? await primeCompriseEnregistree(
          c.reglement,
          paliers,
          prime.palierRang,
          prime.montantHtCents ?? 0,
        )
      : null;
  const origines = await originesDe(photo.map(cle));
  const decisions = await decisionsDe(c, prime.apporteurId, photo, options.lireVentes);
  const versements = await prisma.challengePrimeVersement.findMany({ where: { primeId } });
  const commissions = await commissionsDeLaPrime(prisma, prime);

  return {
    ok: true,
    explication: {
      primeId: prime.id,
      apporteurId: prime.apporteurId,
      statut: prime.statut,
      manuelle,
      // Règlement changé depuis : celui qui fonde la prime n'est plus lisible ici, on ne montre aucun nombre.
      decompteInterdit: !memesNiveaux || reglementExclutToutDecompte(c.reglement),
      challenge: { id: c.id, titre: c.titre, debutLe: c.debutLe, finLe: c.finLe },
      palier: palier
        ? { marche: palier.marche, seuil: palier.seuil, montantHtCents: palier.montantHtCents }
        : null,
      montantHtCents: prime.montantCorrigeHtCents ?? prime.montantHtCents ?? c.primeHtCents,
      ...(comprise?.etat === "lue"
        ? { primeComprise: { mois: comprise.mois, primeHtCents: comprise.primeHtCents } }
        : {}),
      nbJournees: prime.nbJournees,
      atteintLe: prime.atteintLe,
      regle: {
        version,
        // Jamais l'empreinte ni la date d'une AUTRE version que celle qui fonde la prime.
        empreinte: prime.empreinteReglement ?? (memeVersion ? c.reglementSha256 : null),
        publieLe: memeVersion ? c.publieAt : null,
        paiementJusquAu: c.paiementJusquAu,
      },
      comptees: photo.map((p) => ({
        factureId: p.factureId,
        numero: p.numero,
        jourFacture: p.jourFacture,
        journees: p.journees,
        journeesDevis: p.journeesDevis ?? null,
        payeeLe: p.payeeIntegralementLe,
        origine: origines.get(cle(p))!,
      })),
      // Jamais comparée aux conditions d'une AUTRE version : les motifs seraient faux.
      comparaison:
        manuelle || !memesNiveaux
          ? null
          : await comparer(
              c,
              prime,
              paliers?.[0]?.seuil ?? c.seuil,
              photo,
              prime.nbJournees,
              decisions,
              options.lireVentes ?? lireVentesDuChallenge,
            ),
      decision: { par: prime.decideePar, le: prime.decideeAt, motif: prime.motif },
      decisionsJournees: decisions,
      correction:
        prime.montantCorrigeHtCents != null
          ? {
              montantHtCents: prime.montantCorrigeHtCents,
              code: prime.correctionCode,
              motif: prime.correctionMotif,
              par: prime.corrigeePar,
              le: prime.corrigeeAt,
            }
          : null,
      versements: versements
        .map((v) => ({
          palierRang: v.palierRang,
          montantHtCents: v.montantHtCents,
          statut: v.statut,
          decideeLe: v.decideeAt,
        }))
        .sort((a, b) => a.palierRang - b.palierRang),
      commissions: commissions.map(({ commission }) => ({
        id: commission.id,
        montantHtCents: commission.montantCents,
        statut: commission.statut,
        suspendue: !!commission.litigeDepuis,
        autofactureNumero: commission.autofactureNumero ?? null,
        verseeLe: commission.verseeAt ?? null,
      })),
    },
  };
}

/** Les seules primes que l'espace de l'apporteur montre. */
const STATUTS_MONTRES_A_L_APPORTEUR: readonly string[] = ["validee", "a_reprendre"];

export interface ExplicationPrimeEspace {
  primeId: string;
  statut: string;
  manuelle: boolean;
  challenge: { id: string; titre: string; debutLe: Date; finLe: Date };
  /** `seuil` absent quand le règlement exclut tout décompte. */
  palier: { marche: number; seuil?: number; montantHtCents: number } | null;
  montantHtCents: number;
  primeComprise?: ExplicationPrime["primeComprise"];
  atteintLe: Date;
  regle: ExplicationPrime["regle"];
  /** Les trois champs suivants sont absents quand le règlement exclut tout décompte. */
  nbJournees?: number;
  comptees?: Array<
    Omit<JourneeComptee, "origine"> & {
      origine: Pick<OrigineExpliquee, "origine" | "confirmeeParUnePersonne">;
    }
  >;
  comparaison?: ExplicationPrime["comparaison"];
  /** Comptées ou écartées à la main : la mention seule, jamais le motif libre ni l'auteur. Absent : aucune. */
  journeesALaMain?: Array<{
    factureId: string;
    numero: string | null;
    geste: DecisionManuelle["decision"];
    journees: number | null;
  }>;
  versements: Array<{ palierRang: number; montantHtCents: number; statut: string }>;
  commissions: Array<Omit<ExplicationPrime["commissions"][number], "id">>;
}

export type ResultatExplicationEspace =
  | { ok: true; explication: ExplicationPrimeEspace }
  | { ok: false; code: "eteint" | "inconnue" | "presentation" };

const comptee = (j: JourneeComptee) => ({
  factureId: j.factureId,
  numero: j.numero,
  jourFacture: j.jourFacture,
  journees: j.journees,
  journeesDevis: j.journeesDevis,
  payeeLe: j.payeeLe,
  origine: {
    origine: j.origine.origine,
    confirmeeParUnePersonne: j.origine.confirmeeParUnePersonne,
  },
});

const comparaisonEspace = (c: NonNullable<ExplicationPrime["comparaison"]>) => ({
  ecartees: c.ecartees.map((e) => ({
    factureId: e.factureId,
    numero: e.numero,
    jourFacture: e.jourFacture,
    journees: e.journees,
    payeeLe: e.payeeLe,
    motif: e.motif,
    etaitComptee: e.etaitComptee,
  })),
  nouvelles: c.nouvelles.map((n) => ({
    factureId: n.factureId,
    numero: n.numero,
    jourFacture: n.jourFacture,
    journees: n.journees,
    payeeLe: n.payeeLe,
  })),
  nbJourneesAujourdhui: c.nbJourneesAujourdhui,
  ecart: c.ecart,
});

/**
 * La même explication, pour l'espace de l'apporteur : sa prime validée ou à reprendre, recopiée champ par
 * champ, sans décision, auteur ni motif libre. `apporteurId` vient de la session, lue côté serveur.
 */
export async function expliquerPrimePourApporteur(
  primeId: string,
  apporteurId: string,
  /** Une même page explique plusieurs primes : elle partage UNE lecture des ventes. */
  lireVentes: LectureDesVentes = lireVentesDuChallenge,
): Promise<ResultatExplicationEspace> {
  if (!explicationsActives()) return { ok: false, code: "eteint" };
  if (!apporteurId || !estUuid(apporteurId)) return { ok: false, code: "inconnue" };
  const r = await expliquerPrime(primeId, { apporteurId, lireVentes });
  if (!r.ok) return r;
  const x = r.explication;
  if (!STATUTS_MONTRES_A_L_APPORTEUR.includes(x.statut)) return { ok: false, code: "inconnue" };
  const palier = x.palier && {
    marche: x.palier.marche,
    montantHtCents: x.palier.montantHtCents,
    ...(x.decompteInterdit ? {} : { seuil: x.palier.seuil }),
  };
  return {
    ok: true,
    explication: {
      primeId: x.primeId,
      statut: x.statut,
      manuelle: x.manuelle,
      challenge: {
        id: x.challenge.id,
        titre: x.challenge.titre,
        debutLe: x.challenge.debutLe,
        finLe: x.challenge.finLe,
      },
      palier,
      montantHtCents: x.montantHtCents,
      ...(x.primeComprise ? { primeComprise: x.primeComprise } : {}),
      atteintLe: x.atteintLe,
      regle: {
        version: x.regle.version,
        empreinte: x.regle.empreinte,
        publieLe: x.regle.publieLe,
        paiementJusquAu: x.regle.paiementJusquAu,
      },
      ...(x.decompteInterdit
        ? {}
        : {
            nbJournees: x.nbJournees,
            comptees: x.comptees.map(comptee),
            comparaison: x.comparaison && comparaisonEspace(x.comparaison),
            ...(x.decisionsJournees.length > 0
              ? {
                  journeesALaMain: x.decisionsJournees.map((d) => ({
                    factureId: d.factureId,
                    numero: d.numero,
                    geste: d.decision,
                    journees: d.journees,
                  })),
                }
              : {}),
          }),
      versements: x.versements
        .filter((v) => STATUTS_MONTRES_A_L_APPORTEUR.includes(v.statut))
        .map((v) => ({
          palierRang: v.palierRang,
          montantHtCents: v.montantHtCents,
          statut: v.statut,
        })),
      commissions: x.commissions.map((c) => ({
        montantHtCents: c.montantHtCents,
        statut: c.statut,
        suspendue: c.suspendue,
        autofactureNumero: c.autofactureNumero,
        verseeLe: c.verseeLe,
      })),
    },
  };
}
