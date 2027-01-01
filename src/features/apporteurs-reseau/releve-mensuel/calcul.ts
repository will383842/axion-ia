/**
 * Relevé mensuel : le CALCUL. Module PUR (aucune base, aucun e-mail) : il reçoit des lignes DÉJÀ
 * lues et rend le contenu figé `ContenuReleveV1` plus les anomalies à montrer à l'écran.
 *
 * Règles (plan § 5) :
 * - le relevé est arrêté à `coupureAt` (1er M+1 00:00 Paris), à partir des DATES D'ÉVÈNEMENT : un
 *   virement daté après la coupure n'y change rien ; recalculer plus tard rend le même contenu ;
 * - montants en CENTIMES ENTIERS, arrondis au plus proche (la moitié s'éloigne de zéro) ;
 * - la TVA et les totaux sont LUS sur la pièce figée ; la règle et la version du contrat sont LUES
 *   sur la commission, jamais recalculées. Le relevé ne recalcule aucune commission ;
 * - aucune donnée personnelle dans le contenu, aucun identifiant interne.
 */

import { versementMensuelActif } from "../interrupteur-versement-mensuel";
import {
  LIBELLE_PARRAINAGE,
  aVirerPartielCents,
  echeancePaiement,
  jourParis,
} from "../autofacture-donnees";
import { estPrimeChallenge, precisionDePrime } from "../prime-challenge";
import { PALIER_JOURNEE_IA, libellePalierFormation, palierFormationLongue } from "../regles";
import { jsonCanonique } from "./empreinte";
import { bornesPeriode, debutAnnee, exigerPeriodeClose } from "./periode";
import {
  CODES_REGLE_AFFICHABLES,
  FORMAT_VERSION_RELEVE,
  MENTION_PAS_UNE_FACTURE,
  type AnomalieReleve,
  type CodeRegleAffichable,
  type CommissionLue,
  type ContenuReleveV1,
  type EntreeReleve,
  type LigneReleve,
  type PieceLue,
  type PieceReleve,
  type PrimeExpliquee,
  type RegleLue,
  type ReportEnAttenteAutofacture,
  type ReportFactureNonViree,
  type ReportIndicatif,
  type ResultatCalculReleve,
  type TotauxDenormalises,
  type VirementReleve,
} from "./types";

/** Arrondi au centime le plus proche ; la moitié s'éloigne de zéro ; jamais `-0`. */
export function arrondiAuCentime(valeur: number): number {
  const r = Math.sign(valeur) * Math.round(Math.abs(valeur));
  return r === 0 ? 0 : r;
}

// ── Normalisation de l'entrée ───────────────────────────────────────────────────────────────────

function entier(
  valeur: number | null,
  contexte: string,
  anomalies: AnomalieReleve[],
): number | null {
  if (valeur === null) return null;
  if (Number.isInteger(valeur)) return valeur;
  anomalies.push({
    code: "montant_non_entier",
    detail: `${contexte} : ${String(valeur)} arrondi au centime le plus proche`,
  });
  return arrondiAuCentime(valeur);
}

function normaliser(
  entree: EntreeReleve,
  anomalies: AnomalieReleve[],
): { commissions: CommissionLue[]; pieces: PieceLue[] } {
  const vus = new Set<string>();
  const commissions: CommissionLue[] = [];
  for (const c of entree.commissions) {
    if (vus.has(c.id)) continue; // jamais deux fois
    vus.add(c.id);
    commissions.push({
      ...c,
      montantCents: entier(c.montantCents, "montant d'une commission", anomalies),
      factureHtCents: entier(c.factureHtCents, "HT facturé", anomalies),
      prixPublicHtCents: entier(c.prixPublicHtCents, "prix public HT", anomalies),
    });
  }
  const pieces = entree.pieces.map((p) => ({
    ...p,
    totalHtCents: entier(p.totalHtCents, `HT de la pièce ${p.numero}`, anomalies),
    totalTvaCents: entier(p.totalTvaCents, `TVA de la pièce ${p.numero}`, anomalies),
    totalTtcCents: entier(p.totalTtcCents, `TTC de la pièce ${p.numero}`, anomalies),
  }));
  return { commissions, pieces };
}

// ── Libellés ────────────────────────────────────────────────────────────────────────────────────

export interface OptionsCalcul {
  /**
   * Comparaison avec un relevé DÉJÀ figé, jamais pour en figer un (`comparaison.ts`) : les paliers Journée IA
   * et « 3 jours ou plus » s'écrivent comme avant, sous le nom de l'activité. Rien d'autre ne change.
   */
  readonly libellesAnciens?: boolean;
}

/** Les seuls paliers qu'un relevé figé a pu écrire sous le nom de l'activité. */
export const aUnLibelleAncien = (palier: string | null): boolean =>
  palier === PALIER_JOURNEE_IA || palierFormationLongue(palier) !== null;

const PRESTATION_PAR_ACTIVITE: Readonly<Record<string, string>> = {
  formation: "Formation",
  un_a_un: "Accompagnement 1-to-1",
  audit: "Audit",
  implementation: "Mise en service",
  site_web: "Site web",
  conference: "Conférence",
  prime_challenge: "Prime exceptionnelle",
};

// ── Prime de challenge (lot 5-E3, réglage des paliers) ──────────────────────────────────────────

/**
 * Lue avec son explication (`explicationsDesPrimes`) : jamais réglage éteint, jamais pour un challenge
 * d'avant les niveaux. Sans elle, la ligne s'écrit exactement comme avant. Ce module ne lit aucun réglage.
 */
const primeExpliquee = (c: CommissionLue): boolean => c.prime !== undefined && !c.parrainage;

export const LIBELLE_PRIME_SANS_TITRE = "Prime de challenge";

/** Ce qui s'écrit à la place du nom d'entreprise : une prime n'en a pas. */
function entrepriseDe(c: CommissionLue): string | null {
  if (c.parrainage) return null;
  if (!primeExpliquee(c)) return c.primeTitre ?? c.entreprise;
  return c.prime?.titre?.trim() || LIBELLE_PRIME_SANS_TITRE;
}

function detailPrime(p: PrimeExpliquee): string {
  const genre = p.complement ? "Complément de prime" : "Prime exceptionnelle";
  return `${p.avoir ? `Avoir : ${genre.toLowerCase()}` : genre}, ${precisionDePrime(p)}`;
}

function prestation(c: CommissionLue, o: OptionsCalcul): string | null {
  if (primeExpliquee(c) && c.prime) return detailPrime(c.prime);
  if (c.parrainage) return LIBELLE_PARRAINAGE;
  // Comme sur l'autofacture : le palier l'emporte sur l'activité lue sur la facture du client.
  if (!(o.libellesAnciens && aUnLibelleAncien(c.palier))) {
    if (c.palier === PALIER_JOURNEE_IA) return "Journée IA";
    const palier = libellePalierFormation(c.palier);
    if (palier) return palier;
  }
  return PRESTATION_PAR_ACTIVITE[c.activite] ?? "Prestation";
}

function libelleRegle(code: CodeRegleAffichable, c: CommissionLue, o: OptionsCalcul): string {
  switch (code) {
    case "forfait_palier":
      return `Forfait du palier ${prestation(c, o) ?? "de la prestation"}`;
    case "prorata_remise":
      return "Forfait au prorata du prix facturé (art. 4.1 bis)";
    case "forfait_sessions":
      return "Forfait × nombre de sessions";
    case "taux_ht": {
      const base = c.factureHtCents ?? 0;
      const montant = c.montantCents ?? 0;
      if (base > 0 && (montant * 100) % base === 0)
        return `${(montant * 100) / base} % du HT facturé`;
      return "Pourcentage du HT facturé";
    }
    case "plafond_base":
      return "Base plafonnée au total HT hors récurrent";
    case "parrainage_10":
      return "Parrainage : 10 % de la commission du filleul (art. 4.6)";
    case "tarif_avant_date_effet":
      return "Tarif du contrat en vigueur à la commande";
    case "journee_ia":
      return "Forfait Journée IA";
    case "prime_challenge":
      // Commission de test (palier « TEST 1 € », cf. commission-test.ts ; littéral copié pour ne pas importer prisma ici).
      return c.palier === "TEST 1 €"
        ? "Prime exceptionnelle"
        : "Prime exceptionnelle d'un challenge";
    case "prime_demarrage":
      return "Prime de démarrage d'un challenge";
    case "prime_paliers_mois":
      return "Prime des niveaux du mois";
    case "prime_temps_fort":
      return "Prime d'un temps fort";
    case "prime_carte_annee":
      return "Prime de la Carte de l'année";
    case "prime_cooptation_parrain":
      return "Prime pour avoir présenté une personne";
    case "prime_cooptation_presente":
      return "Prime de la personne présentée";
    case "prime_complement":
      return "Complément de prime";
    case "prime_reprise":
      return "Régularisation de prime";
  }
}

/** La règle STOCKÉE sur la commission, ou `null` (jamais recalculée, jamais `formation_3j_plus`). */
function regleLue(
  c: CommissionLue,
  anomalies: AnomalieReleve[],
  o: OptionsCalcul,
): RegleLue | null {
  if (c.regleAppliquee === null) return null;
  if ((CODES_REGLE_AFFICHABLES as readonly string[]).includes(c.regleAppliquee)) {
    const code = c.regleAppliquee as CodeRegleAffichable;
    return { code, libelle: libelleRegle(code, c, o) };
  }
  // Le code réservé (Q7) se tait : ni libellé ni anomalie. Tout autre code est une anomalie.
  if (c.regleAppliquee !== "formation_3j_plus") {
    anomalies.push({ code: "regle_inconnue", detail: `règle « ${c.regleAppliquee} » hors liste` });
  }
  return null;
}

// ── Avoirs rattachés à une autofacture ──────────────────────────────────────────────────────────

// Littéraux copiés de `commissions.ts` (ACTIVITE_NEUTRALISATION) et `resiliation.ts`
// (PREFIXE_PALIER_REPRISE) pour garder ce module pur ; un test vérifie l'égalité.
export const ACTIVITE_NEUTRALISATION = "neutralisation";
export const PREFIXE_PALIER_REPRISE = "reprise-de:";

/** La ligne d'avoir qui neutralise une ligne retenue (art. 4.5) : elle n'est déduite de rien d'autre. */
const estNeutralisation = (c: CommissionLue): boolean =>
  c.activite === ACTIVITE_NEUTRALISATION && !!c.palier?.startsWith(PREFIXE_PALIER_REPRISE);

// ── Dates ───────────────────────────────────────────────────────────────────────────────────────

const emission = (c: CommissionLue): Date => c.autofactureEmiseAt ?? c.majAt;
const dans = (d: Date, debut: Date, fin: Date): boolean => d >= debut && d < fin;
const jour = (d: Date): string => jourParis(d);
const jourEcheance = (d: Date): string => d.toISOString().slice(0, 10);

function comparer(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// ── Sections ────────────────────────────────────────────────────────────────────────────────────

interface Contexte {
  readonly commissions: readonly CommissionLue[];
  readonly pieces: ReadonlyMap<string, PieceLue>;
  readonly coupure: Date;
  readonly anomalies: AnomalieReleve[];
  readonly options: OptionsCalcul;
}

function totauxPiece(
  numero: string,
  lignesHt: number,
  p: PieceLue | undefined,
  anomalies: AnomalieReleve[],
): { ht: number; tva: number; ttc: number } {
  if (!p) {
    anomalies.push({ code: "piece_manquante", detail: `pièce ${numero} introuvable` });
    return { ht: lignesHt, tva: 0, ttc: lignesHt };
  }
  if (p.totalHtCents === null || p.totalTvaCents === null || p.totalTtcCents === null) {
    anomalies.push({ code: "piece_sans_totaux", detail: `pièce ${numero} sans totaux figés` });
    return {
      ht: p.totalHtCents ?? lignesHt,
      tva: p.totalTvaCents ?? 0,
      ttc: p.totalTtcCents ?? lignesHt,
    };
  }
  return { ht: p.totalHtCents, tva: p.totalTvaCents, ttc: p.totalTtcCents };
}

function triLignes(a: LigneReleve, b: LigneReleve): number {
  return (
    comparer(a.dateEmission, b.dateEmission) ||
    comparer(a.pieceNumero, b.pieceNumero) ||
    comparer(a.entreprise ?? "", b.entreprise ?? "") ||
    comparer(a.prestation ?? "", b.prestation ?? "") ||
    a.montantHtCents - b.montantHtCents ||
    // Départage complet : deux lignes égales ici sont identiques, leur ordre ne change rien.
    comparer(jsonCanonique(a), jsonCanonique(b))
  );
}

function triPieces(a: PieceReleve, b: PieceReleve): number {
  return comparer(a.emiseLe, b.emiseLe) || comparer(a.numero, b.numero);
}

function ligneDe(
  c: CommissionLue,
  base: Pick<LigneReleve, "dateEmission" | "pieceNumero" | "montantHtCents" | "statut">,
  anomalies: AnomalieReleve[] | null,
  options: OptionsCalcul,
): LigneReleve {
  const parrain = c.parrainage;
  const regle = anomalies ? regleLue(c, anomalies, options) : null;
  // Une prime ne porte ni facture client, ni encaissement, ni base, ni prix public.
  const sansCommande = parrain || primeExpliquee(c) || c.primeTitre !== undefined;
  return {
    ...base,
    entreprise: entrepriseDe(c),
    prestation: prestation(c, options),
    factureClient:
      sansCommande || !c.factureClientNumero
        ? null
        : {
            numero: c.factureClientNumero,
            date: c.factureClientDate ? jour(c.factureClientDate) : null,
          },
    encaissementIntegralLe:
      // Pour une prime, cette date ne sert qu'à l'échéance : aucun client n'a payé « ce jour-là ».
      sansCommande || estPrimeChallenge(c) || !c.encaissementIntegralAt
        ? null
        : jour(c.encaissementIntegralAt),
    baseHtCents: sansCommande ? null : c.factureHtCents,
    prixPublicHtCents: sansCommande ? null : c.prixPublicHtCents,
    regle,
    renvoiDecompte: anomalies && !regle ? base.pieceNumero : null,
    versionContrat: anomalies && c.versionContrat ? `Contrat v${c.versionContrat}` : null,
    parrainage: parrain,
  };
}

/**
 * L'échéance fixée au contrôle d'une facture reçue ; sinon celle figée sur la pièce (art. 5.4) ;
 * sinon celle du contrat ; sinon celle de l'autofacture.
 */
function echeanceDe(ctx: Contexte, c: CommissionLue): Date {
  return (
    c.recue?.echeanceLe ??
    ctx.pieces.get(c.autofactureNumero ?? "")?.echeanceAt ??
    c.echeanceContrat ??
    echeancePaiement(emission(c), c.encaissementIntegralAt)
  );
}

/** A : commissions facturées (autofacture émise) dans `[debut, fin[`. */
function facturees(ctx: Contexte, debut: Date, fin: Date) {
  const lignesLues = ctx.commissions.filter(
    (c) =>
      c.autofactureNumero !== null &&
      c.avoirNumero === null &&
      c.statut !== "annulee" &&
      dans(emission(c), debut, fin),
  );
  for (const c of lignesLues) {
    if (c.autofactureEmiseAt === null) {
      ctx.anomalies.push({
        code: "emission_incoherente",
        detail: `autofacture ${c.autofactureNumero} sans date d'émission : repli sur la dernière mise à jour`,
      });
    }
  }
  const lignes = lignesLues.map((c) => {
    const verse = c.verseeAt !== null && c.verseeAt < ctx.coupure;
    return ligneDe(
      c,
      {
        dateEmission: jour(emission(c)),
        pieceNumero: c.autofactureNumero!,
        montantHtCents: c.montantCents ?? 0,
        statut: verse
          ? { code: "versee", verseeLe: jour(c.verseeAt!) }
          : {
              code: "facturee",
              echeanceLe: jourEcheance(echeanceDe(ctx, c)),
            },
      },
      ctx.anomalies,
      ctx.options,
    );
  });
  const parNumero = new Map<string, CommissionLue[]>();
  for (const c of lignesLues) {
    parNumero.set(c.autofactureNumero!, [...(parNumero.get(c.autofactureNumero!) ?? []), c]);
  }
  const pieces: PieceReleve[] = [];
  for (const [numero, cs] of parNumero) {
    const p = ctx.pieces.get(numero);
    const t = totauxPiece(
      numero,
      cs.reduce((s, c) => s + (c.montantCents ?? 0), 0),
      p,
      ctx.anomalies,
    );
    pieces.push({
      numero,
      emiseLe: jour(p?.emiseAt ?? new Date(Math.min(...cs.map((x) => emission(x).getTime())))),
      regimeTva: p?.regimeTva ?? null,
      mention293b: p?.regimeTva === "franchise_293b",
      htCents: t.ht,
      tvaCents: t.tva,
      ttcCents: t.ttc,
      renvoiFacture: null,
    });
  }
  return { lignes: lignes.sort(triLignes), pieces: pieces.sort(triPieces) };
}

/** B : avoirs émis dans `[debut, fin[` (date lue sur la pièce de l'avoir). */
function avoirs(ctx: Contexte, debut: Date, fin: Date) {
  const lues: Array<{ c: CommissionLue; p: PieceLue }> = [];
  const vusSansPiece = new Set<string>();
  for (const c of ctx.commissions) {
    if (c.avoirNumero === null || c.statut === "annulee") continue;
    const p = ctx.pieces.get(c.avoirNumero);
    if (!p) {
      if (!vusSansPiece.has(c.avoirNumero)) {
        vusSansPiece.add(c.avoirNumero);
        ctx.anomalies.push({
          code: "avoir_sans_piece",
          detail: `avoir ${c.avoirNumero} sans pièce : il ne peut pas être daté`,
        });
      }
      continue;
    }
    if (dans(p.emiseAt, debut, fin)) lues.push({ c, p });
  }
  const lignes = lues.map(({ c, p }) =>
    ligneDe(
      c,
      {
        dateEmission: jour(p.emiseAt),
        pieceNumero: p.numero,
        montantHtCents: -Math.abs(c.montantCents ?? 0),
        statut: null,
      },
      ctx.anomalies,
      ctx.options,
    ),
  );
  const parNumero = new Map<string, { p: PieceLue; ht: number }>();
  for (const { c, p } of lues) {
    const cur = parNumero.get(p.numero) ?? { p, ht: 0 };
    cur.ht += -Math.abs(c.montantCents ?? 0);
    parNumero.set(p.numero, cur);
  }
  const pieces: PieceReleve[] = [];
  for (const [numero, { p, ht }] of parNumero) {
    const t = totauxPiece(numero, Math.abs(ht), p, ctx.anomalies);
    pieces.push({
      numero,
      emiseLe: jour(p.emiseAt),
      regimeTva: p.regimeTva,
      mention293b: p.regimeTva === "franchise_293b",
      htCents: -Math.abs(t.ht),
      tvaCents: -Math.abs(t.tva),
      ttcCents: -Math.abs(t.ttc),
      renvoiFacture: p.factureRectifiee,
    });
  }
  return { lignes: lignes.sort(triLignes), pieces: pieces.sort(triPieces) };
}

/**
 * Somme TTC cumulée VIRÉE d'une autofacture à l'instant `t` (versements antérieurs à `t`, avoirs
 * émis avant `t`). Sans ligne suspendue et avec des totaux figés : TTC de la pièce moins TTC des
 * avoirs. Sinon : par complément (`aVirerPartielCents`), comme le virement lui-même.
 */
function cumulVire(ctx: Contexte, numero: string, t: Date): number {
  const toutes = ctx.commissions.filter(
    (c) => c.autofactureNumero === numero && c.statut !== "annulee",
  );
  const payables = toutes.filter((c) => c.avoirNumero === null);
  const payees = payables.filter((c) => c.verseeAt !== null && c.verseeAt < t);
  if (payees.length === 0) return 0;
  const suspendues = payables.filter((c) => !(c.verseeAt !== null && c.verseeAt < t));
  // La neutralisation d'une ligne retenue n'est pas une reprise à déduire : la ligne retenue est
  // déjà dans `suspendues` (la déduire aussi ici la retirerait deux fois du viré).
  // Versement mensuel : l'avoir d'une ligne pas encore virée n'a pas été déduit du virement.
  const attendent = new Set(
    versementMensuelActif() ? suspendues.map((c) => `${PREFIXE_PALIER_REPRISE}${c.id}`) : [],
  );
  const reprises = toutes.filter(
    (c) =>
      c.avoirNumero !== null &&
      !estNeutralisation(c) &&
      !(c.palier && attendent.has(c.palier) && !(c.verseeAt !== null && c.verseeAt < t)) &&
      (ctx.pieces.get(c.avoirNumero) === undefined || ctx.pieces.get(c.avoirNumero)!.emiseAt < t),
  );
  const facture = ctx.pieces.get(numero);
  const avoirsPieces = [...new Set(reprises.map((r) => r.avoirNumero!))].map((n) =>
    ctx.pieces.get(n),
  );
  if (
    suspendues.length === 0 &&
    facture?.totalTtcCents != null &&
    avoirsPieces.every((p) => p !== undefined && p.totalTtcCents !== null)
  ) {
    return (
      facture.totalTtcCents - avoirsPieces.reduce((s, p) => s + Math.abs(p!.totalTtcCents!), 0)
    );
  }
  const regimeFacture = facture?.regimeTva ?? null;
  return aVirerPartielCents(
    {
      facture: regimeFacture,
      avoir: (n) => ctx.pieces.get(n)?.regimeTva ?? regimeFacture,
    },
    [...payees, ...reprises].map((c) => ({
      statut: c.statut,
      montantCents: c.montantCents,
      avoirNumero: c.avoirNumero,
    })),
    suspendues.map((c) => c.montantCents ?? 0),
  ).totalCents;
}

/** C : virements réglés dans `[debut, fin[`, regroupés par autofacture. */
function virements(ctx: Contexte, debut: Date, fin: Date): VirementReleve[] {
  const dates = new Map<string, Date>();
  for (const c of ctx.commissions) {
    if (c.autofactureNumero === null || c.avoirNumero !== null || c.statut === "annulee") continue;
    if (c.verseeAt === null || !dans(c.verseeAt, debut, fin)) continue;
    const cur = dates.get(c.autofactureNumero);
    if (!cur || c.verseeAt > cur) dates.set(c.autofactureNumero, c.verseeAt);
  }
  const rendus: VirementReleve[] = [];
  for (const [numero, derniere] of dates) {
    const montant = cumulVire(ctx, numero, fin) - cumulVire(ctx, numero, debut);
    if (montant < 0) {
      ctx.anomalies.push({ code: "virement_negatif", detail: `virement négatif sur ${numero}` });
    }
    rendus.push({
      reference: numero,
      verseLe: jour(derniere),
      montantTtcCents: montant,
      compensation: montant === 0,
    });
  }
  return rendus.sort(
    (a, b) => comparer(a.verseLe, b.verseLe) || comparer(a.reference, b.reference),
  );
}

// ── Report à la coupure ─────────────────────────────────────────────────────────────────────────

function minEcheance(ctx: Contexte, courante: string, c: CommissionLue): string {
  const e = jourEcheance(echeanceDe(ctx, c));
  return e < courante ? e : courante;
}

/**
 * Reste à virer TTC d'une pièce dont un avoir n'a pas le régime de TVA de la facture : même formule
 * que le virement (`aVirerPartielCents`). `null` si tous les régimes sont égaux, ou si celui de la
 * facture est inconnu (pièce absente) : le HT suffit.
 */
function resteTtcSiRegimesMeles(
  ctx: Contexte,
  numero: string,
  dues: readonly CommissionLue[],
  reprises: readonly CommissionLue[],
  suspenduesCents: readonly number[],
): number | null {
  const facture = ctx.pieces.get(numero)?.regimeTva;
  if (facture === undefined) return null;
  const avoir = (n: string) => ctx.pieces.get(n)?.regimeTva ?? facture;
  if (reprises.every((r) => avoir(r.avoirNumero!) === facture)) return null;
  return aVirerPartielCents(
    { facture, avoir },
    [...dues, ...reprises].map((c) => ({
      statut: c.statut,
      montantCents: c.montantCents,
      avoirNumero: c.avoirNumero,
    })),
    suspenduesCents,
  ).totalCents;
}

function report(ctx: Contexte, preparationAt: Date) {
  const { coupure } = ctx;
  const sortieD1 = new Map<string, ReportFactureNonViree>();
  const idsReportes = new Set<string>();
  // Avoirs émis AVANT la coupure et rattachés à une autofacture : une neutralisation retire sa
  // ligne d'origine ; une reprise imputée et non soldée se déduit de la pièce.
  const neutralisees = new Set<string>();
  const reprisesImputees = new Map<string, CommissionLue[]>();
  for (const c of ctx.commissions) {
    if (c.autofactureNumero === null || c.avoirNumero === null || c.statut === "annulee") continue;
    if (!((ctx.pieces.get(c.avoirNumero)?.emiseAt ?? emission(c)) < coupure)) continue;
    // Versement mensuel : un avoir partiel émis avant la coupure et soldé APRÈS (le reste annulé
    // ensuite) était encore, à la coupure, une réduction à déduire et non une neutralisation.
    const soldeeApres = versementMensuelActif() && c.verseeAt !== null && c.verseeAt >= coupure;
    if (estNeutralisation(c) && !soldeeApres) {
      neutralisees.add(c.palier!.slice(PREFIXE_PALIER_REPRISE.length));
    } else if (!(c.verseeAt !== null && c.verseeAt < coupure)) {
      reprisesImputees.set(c.autofactureNumero, [
        ...(reprisesImputees.get(c.autofactureNumero) ?? []),
        c,
      ]);
    }
  }
  // Lignes non virées de chaque pièce : à verser, et neutralisées (suspendues du virement).
  const lignesDeLaPiece = new Map<string, { dues: CommissionLue[]; neutralisees: number[] }>();
  for (const c of ctx.commissions) {
    if (c.autofactureNumero === null || c.avoirNumero !== null || c.statut === "annulee") continue;
    if (!(emission(c) < coupure)) continue;
    if (c.verseeAt !== null && c.verseeAt < coupure) continue;
    idsReportes.add(c.id);
    const piece = lignesDeLaPiece.get(c.autofactureNumero) ?? { dues: [], neutralisees: [] };
    lignesDeLaPiece.set(c.autofactureNumero, piece);
    if (neutralisees.has(c.id)) {
      piece.neutralisees.push(c.montantCents ?? 0);
      continue;
    }
    piece.dues.push(c);
    const cur = sortieD1.get(c.autofactureNumero);
    if (cur) {
      // La date la plus ancienne : le résultat ne dépend pas de l'ordre de lecture.
      const jourEmission = jour(emission(c));
      sortieD1.set(c.autofactureNumero, {
        ...cur,
        emiseLe: jourEmission < cur.emiseLe ? jourEmission : cur.emiseLe,
        echeanceLe: minEcheance(ctx, cur.echeanceLe, c),
        nbLignes: cur.nbLignes + 1,
        htCents: cur.htCents + (c.montantCents ?? 0),
      });
    } else {
      sortieD1.set(c.autofactureNumero, {
        pieceNumero: c.autofactureNumero,
        emiseLe: jour(emission(c)),
        echeanceLe: jourEcheance(echeanceDe(ctx, c)),
        nbLignes: 1,
        htCents: c.montantCents ?? 0,
      });
    }
  }
  const facturesNonVirees: ReportFactureNonViree[] = [];
  for (const f of sortieD1.values()) {
    const reprises = reprisesImputees.get(f.pieceNumero) ?? [];
    const htCents = f.htCents - reprises.reduce((s, c) => s + Math.abs(c.montantCents ?? 0), 0);
    const { dues, neutralisees: suspendues } = lignesDeLaPiece.get(f.pieceNumero)!;
    // Ce qui décide de masquer ou de signaler : le HT, ou, régimes de TVA mêlés, le reste TTC.
    const resteTtc = resteTtcSiRegimesMeles(ctx, f.pieceNumero, dues, reprises, suspendues);
    const reste = resteTtc ?? htCents;
    if (reste === 0) continue;
    if (reste < 0) {
      ctx.anomalies.push({
        code: "report_negatif",
        detail: `reste à virer négatif sur ${f.pieceNumero} : les avoirs dépassent les lignes`,
      });
    }
    // Clé absente hors régimes mêlés : la poser changerait l'empreinte de tous les relevés.
    facturesNonVirees.push({
      ...f,
      htCents,
      ...(resteTtc === null ? {} : { resteTtcCents: resteTtc }),
    });
  }
  facturesNonVirees.sort(
    (a, b) => comparer(a.echeanceLe, b.echeanceLe) || comparer(a.pieceNumero, b.pieceNumero),
  );

  const enAttente: ReportEnAttenteAutofacture[] = [];
  for (const c of ctx.commissions) {
    if (c.statut === "annulee" || c.autofactureAttenteDepuis === null) continue;
    if (!(c.autofactureAttenteDepuis < coupure)) continue;
    if (c.autofactureEmiseAt !== null && c.autofactureEmiseAt < coupure) continue;
    idsReportes.add(c.id);
    enAttente.push({
      entreprise: entrepriseDe(c),
      prestation: prestation(c, ctx.options),
      montantHtCents: c.montantCents ?? 0,
      motif: c.autofactureAttenteMotif,
      depuisLe: jour(c.autofactureAttenteDepuis),
    });
  }
  enAttente.sort(
    (a, b) =>
      comparer(a.depuisLe, b.depuisLe) ||
      comparer(a.entreprise ?? "", b.entreprise ?? "") ||
      comparer(a.prestation ?? "", b.prestation ?? "") ||
      a.montantHtCents - b.montantHtCents ||
      comparer(jsonCanonique(a), jsonCanonique(b)),
  );

  const indicatif: ReportIndicatif = { auJour: jour(preparationAt), lignes: [] };
  for (const c of ctx.commissions) {
    if (idsReportes.has(c.id) || !(c.creeAt < coupure)) continue;
    if (["annulee", "versee", "reprise", "retenue"].includes(c.statut)) continue;
    const statut =
      c.litigeDepuis !== null
        ? c.activite === "prime_challenge" && c.geleeParRecompte
          ? "suspendue_recompte"
          : c.rejetBancaire
            ? "suspendue_paiement"
            : "litige"
        : c.statut === "a_qualifier" || c.statut === "en_attente_vigilance"
          ? c.statut
          : null;
    if (statut === null) continue;
    indicatif.lignes.push({
      entreprise: entrepriseDe(c),
      prestation: prestation(c, ctx.options),
      statut,
      montantHtCents: c.montantCents,
    });
  }
  indicatif.lignes.sort(
    (a, b) =>
      comparer(a.statut, b.statut) ||
      comparer(a.entreprise ?? "", b.entreprise ?? "") ||
      comparer(a.prestation ?? "", b.prestation ?? "") ||
      (a.montantHtCents ?? 0) - (b.montantHtCents ?? 0) ||
      comparer(jsonCanonique(a), jsonCanonique(b)),
  );
  return { facturesNonVirees, enAttenteAutofacture: enAttente, indicatif };
}

/**
 * Reprise déjà notée dont aucun avoir n'est émis à la coupure (même définition que la liste du versement :
 * sans autofacture ni virement). Annoncée seulement : elle n'entre dans aucun total.
 */
function aDeduire(ctx: Contexte): number {
  return somme(
    ctx.commissions
      .filter((c) => {
        if (c.statut !== "reprise" || estNeutralisation(c) || !(c.creeAt < ctx.coupure))
          return false;
        if (c.autofactureNumero !== null || c.verseeAt !== null) return false;
        const avoir = c.avoirNumero === null ? undefined : ctx.pieces.get(c.avoirNumero);
        return c.avoirNumero === null || (!!avoir && avoir.emiseAt >= ctx.coupure);
      })
      .map((c) => Math.abs(c.montantCents ?? 0)),
  );
}

// ── Point d'entrée ──────────────────────────────────────────────────────────────────────────────

const somme = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);

export function calculerReleve(
  entree: EntreeReleve,
  options: OptionsCalcul = {},
): ResultatCalculReleve {
  exigerPeriodeClose(entree.periode, entree.preparationAt);
  const anomalies: AnomalieReleve[] = [];
  const { commissions, pieces } = normaliser(entree, anomalies);
  const { debut, coupure } = bornesPeriode(entree.periode);
  const piecesParNumero = new Map(pieces.map((p) => [p.numero, p]));
  const ctx: Contexte = {
    commissions,
    pieces: piecesParNumero,
    coupure,
    anomalies,
    options,
  };

  const a = facturees(ctx, debut, coupure);
  const b = avoirs(ctx, debut, coupure);
  const c = virements(ctx, debut, coupure);

  // Cumul de l'année : calcul direct sur [1er janvier ; coupure[, jamais à partir des relevés précédents.
  const muet: Contexte = { ...ctx, anomalies: [] };
  const debutA = debutAnnee(entree.periode);
  const aAn = facturees(muet, debutA, coupure);
  const bAn = avoirs(muet, debutA, coupure);
  const cAn = virements(muet, debutA, coupure);

  const factureHtCents = somme(a.pieces.map((p) => p.htCents));
  const avoirHtCents = Math.abs(somme(b.pieces.map((p) => p.htCents)));
  const versees = a.lignes.filter((l) => l.statut?.code === "versee");
  const enCours = a.lignes.filter((l) => l.statut?.code === "facturee");

  // Clé absente à zéro : la poser changerait l'empreinte de tous les relevés.
  const aDeduireHtCents = aDeduire(ctx);

  const contenu: ContenuReleveV1 = {
    formatVersion: FORMAT_VERSION_RELEVE,
    periode: entree.periode,
    coupureAt: coupure.toISOString(),
    mention: MENTION_PAS_UNE_FACTURE,
    aucunMouvement: a.lignes.length === 0 && b.lignes.length === 0 && c.length === 0,
    facturees: a,
    avoirs: b,
    virements: c,
    ...(entree.aVerser ? { aVerser: entree.aVerser } : {}),
    ...(aDeduireHtCents > 0 ? { aDeduireHtCents } : {}),
    sousTotaux: {
      facturees: { nb: enCours.length, htCents: somme(enCours.map((l) => l.montantHtCents)) },
      versees: { nb: versees.length, htCents: somme(versees.map((l) => l.montantHtCents)) },
    },
    totaux: {
      factureHtCents,
      avoirHtCents,
      netHtCents: factureHtCents - avoirHtCents,
      tvaCents: somme(a.pieces.map((p) => p.tvaCents)) + somme(b.pieces.map((p) => p.tvaCents)),
      ttcCents: somme(a.pieces.map((p) => p.ttcCents)) + somme(b.pieces.map((p) => p.ttcCents)),
      vireTtcCents: somme(c.map((v) => v.montantTtcCents)),
    },
    report: report(ctx, entree.preparationAt),
    cumulAnnee: {
      annee: Number(entree.periode.slice(0, 4)),
      factureHtCents: somme(aAn.pieces.map((p) => p.htCents)),
      avoirHtCents: Math.abs(somme(bAn.pieces.map((p) => p.htCents))),
      netHtCents: somme(aAn.pieces.map((p) => p.htCents)) + somme(bAn.pieces.map((p) => p.htCents)),
      netTtcCents:
        somme(aAn.pieces.map((p) => p.ttcCents)) + somme(bAn.pieces.map((p) => p.ttcCents)),
      vireTtcCents: somme(cAn.map((v) => v.montantTtcCents)),
    },
  };
  return { contenu: avecNumerosRecus(contenu, commissions), anomalies };
}

/**
 * Facture reçue de la personne : le relevé porte SON numéro, jamais notre référence. Le calcul reste fait sur
 * la référence ; sans facture reçue, le contenu est identique au champ près (empreinte comprise).
 */
function avecNumerosRecus(
  contenu: ContenuReleveV1,
  commissions: readonly CommissionLue[],
): ContenuReleveV1 {
  const numeros = new Map(
    commissions.flatMap((c) =>
      c.recue && c.autofactureNumero ? [[c.autofactureNumero, c.recue.numero] as const] : [],
    ),
  );
  if (numeros.size === 0) return contenu;
  const de = (n: string) => numeros.get(n) ?? n;
  const recue = (n: string) => (numeros.has(n) ? { recue: true as const } : {});
  return {
    ...contenu,
    facturees: {
      lignes: contenu.facturees.lignes.map((l) => ({
        ...l,
        pieceNumero: de(l.pieceNumero),
        renvoiDecompte: l.renvoiDecompte && de(l.renvoiDecompte),
      })),
      pieces: contenu.facturees.pieces.map((p) => ({ ...p, numero: de(p.numero) })),
    },
    virements: contenu.virements.map((v) => ({
      ...v,
      reference: de(v.reference),
      ...recue(v.reference),
    })),
    report: {
      ...contenu.report,
      facturesNonVirees: contenu.report.facturesNonVirees.map((f) => ({
        ...f,
        pieceNumero: de(f.pieceNumero),
        ...recue(f.pieceNumero),
      })),
    },
  };
}

/** Totaux dénormalisés pour les statistiques (lus sur le contenu, jamais pour réémettre). */
export function totauxDenormalises(contenu: ContenuReleveV1): TotauxDenormalises {
  return {
    nbLignes: contenu.facturees.lignes.length + contenu.avoirs.lignes.length,
    facturesHtCents: contenu.totaux.factureHtCents,
    avoirsHtCents: contenu.totaux.avoirHtCents,
    viresTtcCents: contenu.totaux.vireTtcCents,
    enAttenteHtCents:
      somme(contenu.report.facturesNonVirees.map((f) => f.htCents)) +
      somme(contenu.report.enAttenteAutofacture.map((e) => e.montantHtCents)),
    cumulAnneeHtCents: contenu.cumulAnnee.netHtCents,
  };
}
