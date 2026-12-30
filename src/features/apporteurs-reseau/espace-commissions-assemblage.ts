/**
 * Réseau d'apporteurs — l'assemblage PUR de la page « Mes commissions » (lecture seule).
 *
 * Reçoit des lignes DÉJÀ lues, filtrées par apporteur, et rend une vue à liste blanche : aucun
 * champ « ...ligne », jamais un identifiant interne, un palier brut, un motif de contestation ni
 * une donnée d'un autre apporteur. Ne calcule aucune commission : il recopie `montantCents`.
 * Aucun total, compteur, objectif ni classement n'est produit.
 */

import {
  estDuVersement,
  groupesDeVersement,
  phraseDuGroupe,
  premierVersement,
  quandVerse,
} from "./versement-affiche";
import { PREFIXE_PALIER_REPRISE } from "./releve-mensuel/calcul";
import { versementMensuelActif } from "./interrupteur-versement-mensuel";
import { echeancePaiement, aVirerPartielCents, jourParis } from "./autofacture-donnees";
import { MOTIF_FACTURE_APPORTEUR } from "./contrat-primes-reglement";
import { estFactureRecue } from "./facture-recue-regles";
import { etatAvantReponse, etatPourApporteur, type EtatDeclaration } from "./declaration-regles";
import {
  etatPrincipal,
  facettesCommission,
  type EtatPrincipal,
  type StatutLigne,
} from "./etat-commission";
import { echeanceExamen } from "@/server/equipe/demandes/echeance-examen";
import { reservationPourAffichage } from "./regle-attribution";
import type { VerificationVue } from "./textes-verification";
import { libellePalierFormation } from "./regles";
import { pourquoiMontantEspace, type PourquoiMontantEspace } from "./pourquoi-montant";

export type RegimeTva = "assujetti" | "franchise_293b" | null;

export interface PresentationLue {
  id: string;
  denomination: string;
  recueAt: Date;
  statut: string;
  contactEnvoyeAt: Date | null;
  protegeeJusquAt: Date | null;
  /** M10 : avec la fin du contrat, dit si le droit a été gardé. Absents : rien ne change. */
  confirmeeAt?: Date | null;
  apporteur?: { resilieAt: Date | null } | null;
}

export interface ReservationLue {
  presentationId: string;
  reserveeJusquAt: Date;
  valideeAt: Date | null;
  rendezVousPrisAt?: Date | null;
}

export interface CommissionLue {
  id: string;
  presentationId: string | null;
  /** Propriétaire de la présentation rattachée (jamais affiché), `null` sans présentation. */
  presentationApporteurId: string | null;
  parrainage: boolean;
  activite: string;
  palier: string | null;
  montantCents: number | null;
  statut: StatutLigne;
  releveMois: string | null;
  autofactureNumero: string | null;
  autofactureEmiseAt: Date | null;
  avoirNumero: string | null;
  autofactureAttenteMotif: string | null;
  litigeDepuis: Date | null;
  /** La suspension vient d'un recompte de prime (aucun litige du client). */
  geleeParRecompte?: boolean;
  /** Suspendue parce que le paiement du client a été rejeté (3-G3). */
  rejetBancaire?: boolean;
  verseeAt: Date | null;
  majAt: Date;
  /** Figé lu pour « Pourquoi ce montant ? ». Absent (non lu) : le tiroir ne dit rien de plus. */
  regleAppliquee?: string | null;
  motifNul?: "animee_par_l_apporteur" | null;
  paiementIntegralLe?: Date | null;
}

/** L'état montré à l'apporteur : celui de la ligne, plus le gel d'une prime par un recompte. */
export type EtatAffiche =
  | EtatPrincipal
  | "suspendue_recompte"
  | "suspendue_paiement"
  /** Prime validée, payée sur la facture de la personne : elle reste à envoyer, ou à vérifier. */
  | "facture_a_envoyer"
  | "facture_a_controler";

export interface CommissionVue {
  cle: string;
  nature: string | null;
  /** Montant HT à afficher ; `null` : aucun montant n'est affiché (jamais « 0 € » par défaut). */
  montantCents: number | null;
  etat: EtatAffiche;
  numeroFacture: string | null;
  factureLe: Date | null;
  echeanceLe: Date | null;
  verseeLe: Date | null;
  numeroAvoir: string | null;
  /** Facture REÇUE de la personne (son numéro) : aucun PDF de notre série à télécharger. */
  factureRecue?: true;
  /** La dernière facture envoyée par la personne pour cette prime a été refusée : le code du motif. */
  factureRefusee?: { motif: string };
  /**
   * Vérification de la présentation de l'apporteur : absent quand il n'y en a pas (la vue d'avant, au champ près).
   * Jamais posé sur une part de parrainage ni sur une prime.
   */
  verification?: VerificationVue;
  /** « Pourquoi ce montant ? » (source commune, sans prix du client) : lignes d'entreprise seulement. */
  pourquoi?: PourquoiMontantEspace;
  /** Vrai : aucune date de versement ne doit être promise (sans en dire la raison). Posé avec `pourquoi`. */
  versementSansDate?: true;
  /** Vrai : prime, qui n'est ni une commission ni prévue par le contrat. */
  prime?: true;
  /** Vrai : la prime attend aussi l'attestation de vigilance et le justificatif d'immatriculation. */
  piecesAttendues?: true;
  /** Prime « facture à envoyer » : la personne peut aussi donner son accord, sans écrire de facture. */
  accordPossible?: true;
}

export interface EntrepriseVue {
  /** Position dans la liste : jamais l'identifiant interne de la présentation. */
  cle: string;
  denomination: string;
  presenteeLe: Date;
  etat: EtatDeclaration;
  /** Fin de réservation : seulement si `PresentationReservation` la porte. */
  reserveeJusquAu: Date | null;
  /** Date de l'état (réservée, terminée, validée…) : la même que « Vos déclarations ». */
  jusquAu: Date | null;
  /** Jours de Paris restant pour un rendez-vous (0 = dernier jour) ; `null` hors « Réservée ». */
  joursRestants: number | null;
  rendezVousPris?: true;
  /** Contrat terminé : le droit acquis avant la fin est gardé, il n'a pas « expiré ». */
  droitGarde?: true;
  valideeLe: Date | null;
  commissions: CommissionVue[];
}

export interface PieceVue {
  numero: string;
  genre: "facture" | "avoir";
  le: Date | null;
}

export interface VirementAVenirVue {
  /** Versement mensuel allumé seulement : la phrase qui dit quand, selon le contrat. */
  versement?: string;
  numero: string;
  factureLe: Date;
  echeanceLe: Date;
  /** Facture reçue de la personne : aucun PDF de notre série à télécharger. */
  factureRecue?: true;
  /** `null` : régime de TVA inconnu, aucun chiffre. */
  montants: null | { htCents: number; tvaCents: number | null; ttcCents: number };
  regime: RegimeTva;
  /** Vrai : la pièce porte une prime, dont la date ne suit aucun encaissement client. */
  prime?: true;
  /** Versement mensuel : la pièce fait partie du prochain versement. */
  duProchain?: true;
}

export interface VersementMensuelVue {
  /** La personne relève de la règle « au 10 du mois suivant ». */
  auDix: boolean;
  /** « Vos clients ont fini de payer en … », un par mois de paiement. */
  resume: string[];
  prochain: { htCents: number | null; quand: string } | null;
}

export interface EspaceCommissionsVue {
  /** Versement mensuel allumé seulement ; absent, l'écran est celui d'avant. */
  versementMensuel?: VersementMensuelVue;
  entreprises: EntrepriseVue[];
  horsEntreprise: CommissionVue[];
  virements: VirementAVenirVue[];
  /** Vrai : `virements` vide ne veut PAS dire « aucun virement » (liste tronquée, examen illisible). */
  virementsIndisponibles?: boolean;
  /** Changement de compte bancaire ouvert, aucun virement ne part : la personne doit le confirmer, ou nous répondre. */
  virementsGeles?: "a_confirmer" | "confirmee";
  /** Le changement de compte n'a pas pu être lu : aucune date ni virement ne se promet. */
  gelIllisible?: true;
  pieces: PieceVue[];
  tronque: boolean;
}

export const BORNE_PRESENTATIONS = 100;
export const BORNE_COMMISSIONS = 300;

function nature(l: Pick<CommissionLue, "activite" | "palier">): string | null {
  const palier = libellePalierFormation(l.palier);
  if (palier) return palier;
  if (l.activite === "audit") return "Audit";
  if (l.activite === "implementation") return "Mise en service";
  return null;
}

const emission = (l: Pick<CommissionLue, "autofactureEmiseAt" | "majAt">): Date =>
  l.autofactureEmiseAt ?? l.majAt;

const MONTRE_MONTANT: ReadonlySet<EtatAffiche> = new Set([
  "suspendue",
  "suspendue_recompte",
  "suspendue_paiement",
  "facturee",
  "en_attente_pieces",
  "en_attente_fiche",
  "en_attente_fiche_solde_negatif",
  "due",
  "versee",
  "facture_a_envoyer",
  "facture_a_controler",
]);

/** Dates de paiement intégral du client, par numéro d'autofacture (le délai de 30 jours en part). */
type PaiementsIntegraux = ReadonlyMap<string, Date | null>;

/** États où une phrase de vérification a un sens : la commission existe et n'est ni versée, ni reprise, ni annulée. */
const VERIFIABLE: ReadonlySet<EtatPrincipal> = new Set([
  "a_preciser",
  "suspendue",
  "facturee",
  "en_attente_pieces",
  "en_attente_fiche",
  "en_attente_fiche_solde_negatif",
  "due",
]);

/** Ce que l'écran sait de l'examen, par présentation (de l'apporteur lui-même seulement). */
export interface ExamenAffiche {
  /** Examen ouvert. */
  readonly enCours: ReadonlySet<string>;
  /** Examen clos, appel maintenu. */
  readonly termines: ReadonlySet<string>;
  /** Jour d'ouverture de l'examen, par présentation : la date promise se calcule avec (`echeanceExamen`). */
  readonly ouvertures?: ReadonlyMap<string, Date>;
}

function verificationDe(
  l: CommissionLue,
  etat: EtatPrincipal,
  examen: ExamenAffiche | undefined,
  maintenant: Date,
  paiements?: PaiementsIntegraux,
  paiementsClient?: PaiementsIntegraux,
  contrat?: ReadonlyMap<string, Date>,
  figees?: EcheancesFigees,
): { verification: VerificationVue } | Record<string, never> {
  if (!examen || l.presentationId === null || !VERIFIABLE.has(etat)) return {};
  if (examen.enCours.has(l.presentationId)) {
    // La plus proche entre le 15e jour de l'examen et l'échéance de 30 jours de l'autofacture ; une date qui manque :
    // la phrase sans date. Une date atteinte n'est jamais promise (comparaison en JOURS DE PARIS).
    const limite = echeanceExamen({
      ouvertAt: examen.ouvertures?.get(l.presentationId),
      emissionAutofacture: l.autofactureNumero ? emission(l) : null,
      paiementIntegral: l.autofactureNumero
        ? (paiementsClient?.has(l.autofactureNumero) ? paiementsClient : paiements)?.get(
            l.autofactureNumero,
          )
        : null,
      echeancePiece: l.autofactureNumero ? contrat?.get(l.autofactureNumero) : null,
      echeanceFigee: l.autofactureNumero ? figees?.get(l.autofactureNumero) : null,
    });
    return {
      verification: {
        phase: "en_cours",
        avantLe: limite && jourParis(limite) > jourParis(maintenant) ? limite : null,
      },
    };
  }
  // « Terminée » sous un statut suspendu (litige) se contredirait : la commission ne « suit pas son cours ».
  if (examen.termines.has(l.presentationId) && etat !== "suspendue")
    return { verification: { phase: "terminee" } };
  return {};
}

function pourquoiDe(
  l: CommissionLue,
  sansDate: boolean,
): Pick<CommissionVue, "pourquoi" | "versementSansDate"> {
  if (l.regleAppliquee === undefined) return {};
  // Objet construit champ par champ : rien d'autre de la ligne ne peut le traverser.
  const pourquoi = pourquoiMontantEspace({
    activite: l.activite,
    palier: l.palier,
    parrainage: l.parrainage,
    statut: l.statut,
    montantCents: l.montantCents,
    regleAppliquee: l.regleAppliquee,
    motifNul: l.motifNul ?? null,
    litigeDepuis: l.litigeDepuis,
    paiementIntegralLe: l.paiementIntegralLe ?? null,
    verseeLe: l.verseeAt,
  });
  return {
    ...(pourquoi ? { pourquoi } : {}),
    ...(sansDate ? { versementSansDate: true as const } : {}),
  };
}

function vueLigne(
  l: CommissionLue,
  etat: EtatAffiche,
  cle: string,
  paiements?: PaiementsIntegraux,
  verification: { verification: VerificationVue } | Record<string, never> = {},
  contrat?: ReadonlyMap<string, Date>,
  figees?: EcheancesFigees,
): CommissionVue {
  const m = l.montantCents;
  const reprise = etat === "reprise_a_deduire" || etat === "reprise_deduite";
  const montant =
    reprise && m !== null && m !== 0
      ? Math.abs(m)
      : MONTRE_MONTANT.has(etat) && m !== null && m !== 0
        ? m
        : null;
  const facturee = l.autofactureNumero !== null && etat !== "annulee";
  const e = facturee ? emission(l) : null;
  return {
    cle,
    nature: nature(l),
    montantCents: montant,
    etat,
    numeroFacture: etat === "facturee" || etat === "versee" ? l.autofactureNumero : null,
    factureLe: etat === "facturee" || etat === "versee" ? e : null,
    echeanceLe:
      etat === "facturee" && e
        ? ((l.autofactureNumero ? figees?.get(l.autofactureNumero) : null) ??
          (l.autofactureNumero ? contrat?.get(l.autofactureNumero) : null) ??
          echeancePaiement(e, l.autofactureNumero ? paiements?.get(l.autofactureNumero) : null))
        : null,
    verseeLe: etat === "versee" || etat === "reprise_deduite" ? (l.verseeAt ?? null) : null,
    numeroAvoir: l.avoirNumero,
    ...verification,
  };
}

function etatDe(l: CommissionLue): EtatPrincipal {
  return etatPrincipal(
    facettesCommission({
      statut: l.statut,
      montantCents: l.montantCents,
      releveMois: l.releveMois,
      autofactureNumero: l.autofactureNumero,
      autofactureAttenteMotif: l.autofactureAttenteMotif,
      litigeDepuis: l.litigeDepuis,
      activite: l.activite,
    }),
    l.montantCents,
  );
}

function virements(
  lignes: readonly CommissionLue[],
  regimeRepli: RegimeTva,
  regimes?: RegimesLus,
  paiements?: PaiementsIntegraux,
  enExamen?: ReadonlySet<string>,
  contrat?: ReadonlyMap<string, Date>,
  figees?: EcheancesFigees,
): VirementAVenirVue[] {
  // Présentation dont l'appel d'origine est en examen ou non retenu : même chemin que le litige (la ligne n'est pas
  // comptée « à virer »), SANS en dire la raison (aucun libellé, aucun état de ligne ne change).
  const examen = (l: CommissionLue) =>
    !!enExamen && l.presentationId !== null && enExamen.has(l.presentationId);
  const parNumero = new Map<string, CommissionLue[]>();
  for (const l of lignes) {
    if (!l.autofactureNumero) continue;
    parNumero.set(l.autofactureNumero, [...(parNumero.get(l.autofactureNumero) ?? []), l]);
  }
  const out: VirementAVenirVue[] = [];
  for (const [numero, ls] of parNumero) {
    const suspendue = (l: CommissionLue) =>
      l.statut === "retenue" || (l.statut === "due" && (l.litigeDepuis !== null || examen(l)));
    // Versement mensuel : l'avoir d'une ligne en attente attend avec elle, comme au virement.
    const attendent = new Set(
      versementMensuelActif()
        ? ls
            .filter((l) => l.statut === "due" && suspendue(l))
            .map((l) => `${PREFIXE_PALIER_REPRISE}${l.id}`)
        : [],
    );
    const aVirer = ls.filter(
      (l) =>
        (l.statut === "due" && l.litigeDepuis === null && !examen(l)) ||
        (l.statut === "reprise" && !l.verseeAt && !(l.palier && attendent.has(l.palier))),
    );
    if (!aVirer.some((l) => l.statut === "due")) continue;
    const suspendues = ls.filter(suspendue).map((l) => l.montantCents ?? 0);
    const date = new Date(Math.min(...ls.map((l) => emission(l).getTime())));
    // Le régime de la PIÈCE (figé à son émission) ; sans pièce lue, celui de la fiche (repli).
    const regime = regimes?.get(numero) ?? regimeRepli;
    const base = {
      numero,
      factureLe: date,
      echeanceLe:
        figees?.get(numero) ??
        contrat?.get(numero) ??
        echeancePaiement(date, paiements?.get(numero)),
      regime,
      ...(aVirer.some((l) => l.activite === "prime_challenge") ? { prime: true as const } : {}),
    };
    // Mêmes garde-fous que la console : jamais de virement affiché quand rien n'est à virer.
    const { totalCents, partielPossible } = aVirerPartielCents(
      { facture: regime, avoir: (n) => regimes?.get(n) ?? regime },
      aVirer,
      suspendues,
    );
    if (!partielPossible || totalCents <= 0) continue;
    if (regime === null) {
      out.push({ ...base, montants: null });
      continue;
    }
    const ht = aVirer.reduce(
      (s, l) =>
        s + (l.statut === "reprise" ? -Math.abs(l.montantCents ?? 0) : (l.montantCents ?? 0)),
      0,
    );
    out.push({
      ...base,
      montants: {
        htCents: ht,
        tvaCents: regime === "assujetti" ? totalCents - ht : null,
        ttcCents: totalCents,
      },
    });
  }
  return out.sort((a, b) => a.factureLe.getTime() - b.factureLe.getTime());
}

/** Échéance figée des pièces qui en portent une, par numéro. */
export type EcheancesFigees = ReadonlyMap<string, Date>;

/** Régime de TVA FIGÉ de chaque pièce (autofacture ou avoir), par numéro. */
export type RegimesLus = ReadonlyMap<string, RegimeTva>;

const eurosDeResume = (cents: number): string =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export function assemblerEspaceCommissions(e: {
  apporteurId: string;
  /** Régime de la fiche : repli seulement, pour une pièce dont le régime figé n'est pas lu. */
  regimeTva: RegimeTva;
  regimes?: RegimesLus;
  paiementsIntegraux?: PaiementsIntegraux;
  /** Échéances figées sur les pièces, par numéro. Absent : calcul habituel. */
  echeancesFigees?: EcheancesFigees;
  /** Factures reçues de l'apporteur, par référence interne : son numéro et l'échéance fixée au contrôle. */
  recues?: ReadonlyMap<string, { numero: string; dateFacture: Date; echeanceLe: Date | null }>;
  /** Pièces qui portent aussi une prime : le paiement du client seul, pour la date d'un examen. */
  paiementsClient?: PaiementsIntegraux;
  /** Contrat 2.13 : l'échéance par numéro d'autofacture ; absente, calcul à 30 jours. */
  echeancesContrat?: ReadonlyMap<string, Date>;
  /** La même, sans les primes de la pièce : pour la date d'un examen seulement. */
  echeancesVerification?: ReadonlyMap<string, Date>;
  maintenant: Date;
  presentations: readonly PresentationLue[];
  /** Présentations avec un rendez-vous pris et pas encore validé (affichage seulement). */
  rendezVousPris?: ReadonlySet<string>;
  /** Nouvel espace : « Reçue, en vérification » tant que l'équipe n'a pas répondu. */
  nouvelEspace?: boolean;
  reservations: readonly ReservationLue[];
  commissions: readonly CommissionLue[];
  tronque: boolean;
  /** Lignes de prime couvertes par une facture de la personne reçue et pas encore contrôlée. */
  facturesAControler?: ReadonlySet<string>;
  /** Lignes de prime dont la dernière facture reçue a été refusée : le code du motif. */
  facturesRefusees?: ReadonlyMap<string, string>;
  /** Lignes dont la prime attend un accord que la personne peut donner tout de suite. */
  accordsPossibles?: ReadonlySet<string>;
  /** Accord de facturation allumé : une prime due se montre aussi pendant l'heure où sa facture se prépare. */
  primesEnPreparation?: boolean;
  /**
   * Présentations dont l'appel d'origine est en examen ou non retenu (`etatExamenPresentations`). Absent ou vide :
   * résultat strictement identique à avant. Jamais affiché : seul le virement à venir en tient compte.
   */
  presentationsSuspendues?: ReadonlySet<string>;
  /**
   * Ce qui s'affiche de l'examen sur les commissions de la PROPRE présentation de l'apporteur. Absent : rien de plus.
   * Jamais lu pour une part de parrainage (silence : voir plus bas).
   */
  examen?: ExamenAffiche;
  /** La lecture de l'examen a échoué : aucune date de versement n'est promise. */
  examenIllisible?: boolean;
  /** Versement mensuel allumé. Absent : résultat strictement identique à avant. */
  versementMensuel?: {
    auDix: boolean;
    /** Par pièce : le VRAI paiement (Journée qui atteint le niveau, pour une prime). */
    paiements: ReadonlyMap<string, Date>;
    /** Pièces de primes vérifiées après le paiement : combien de primes. */
    verifiees?: ReadonlyMap<string, number>;
    /** Pièces dont une prime est due un autre mois que le paiement du client. */
    dues?: ReadonlyMap<string, { primes: number; commissions: boolean }>;
  };
  /**
   * Lot 5-E8 : reçoit, À CÔTÉ de la vue (jamais dedans), l'identifiant de la commission derrière chaque
   * ligne d'entreprise ou de prime. La clé est l'objet de la vue lui-même : ne pas le recopier.
   */
  lignes?: Map<CommissionVue, string>;
}): EspaceCommissionsVue {
  const resa = new Map(e.reservations.map((r) => [r.presentationId, r]));
  const propres = new Set(e.presentations.map((p) => p.id));

  // Garde de cloisonnement (défense en profondeur : la requête filtre déjà par apporteur).
  const mes = e.commissions.filter((c) => {
    if (c.presentationId === null) return true;
    // Une part de parrainage porte la présentation du FILLEUL : elle n'est jamais rattachée ni
    // affichée par entreprise, sa ligne est regroupée par autofacture (présentation non lue).
    if (c.parrainage) return true;
    return c.presentationApporteurId === e.apporteurId;
  });

  const parPresentation = new Map<string, CommissionVue[]>();
  const hors: CommissionVue[] = [];
  const parrainages = new Map<string, CommissionLue[]>();

  const suivie = (l: CommissionLue, ligne: CommissionVue): CommissionVue => {
    e.lignes?.set(ligne, l.id);
    return ligne;
  };

  for (const c of mes) {
    const etat = etatDe(c);
    if (etat === "masquee") continue;
    if (c.parrainage) {
      // Parrainage : regroupé par autofacture, jamais rattaché à une entreprise, jamais avant facture.
      if (c.autofactureNumero && (c.statut === "due" || c.statut === "versee")) {
        parrainages.set(c.autofactureNumero, [...(parrainages.get(c.autofactureNumero) ?? []), c]);
      }
      continue;
    }
    if (c.activite === "prime_challenge") {
      // Validée sans mandat : aucune pièce à notre nom, la ligne attend la facture de la personne.
      const surSaFacture =
        c.autofactureNumero === null &&
        c.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR &&
        c.montantCents !== null &&
        (c.statut === "due" || c.statut === "en_attente_vigilance");
      if (surSaFacture)
        hors.push(
          suivie(c, {
            ...vueLigne(
              c,
              etat === "suspendue"
                ? c.geleeParRecompte
                  ? "suspendue_recompte"
                  : c.rejetBancaire
                    ? "suspendue_paiement"
                    : etat
                : e.facturesAControler?.has(c.id)
                  ? "facture_a_controler"
                  : "facture_a_envoyer",
              `h${hors.length}`,
            ),
            nature: "Prime exceptionnelle",
            prime: true,
            ...(c.statut === "en_attente_vigilance" ? { piecesAttendues: true as const } : {}),
            ...(e.accordsPossibles?.has(c.id) ? { accordPossible: true as const } : {}),
            ...(e.facturesRefusees?.has(c.id) && !e.facturesAControler?.has(c.id)
              ? { factureRefusee: { motif: e.facturesRefusees.get(c.id)! } }
              : {}),
          }),
        );
      // Avec mandat : validée, l'autofacture attend les pièces ou une information. L'argent est dû, il se montre.
      else if (
        c.autofactureNumero === null &&
        (c.statut === "en_attente_vigilance" ||
          (c.statut === "due" &&
            (c.autofactureAttenteMotif !== null || e.primesEnPreparation === true)))
      )
        hors.push(
          suivie(c, {
            ...vueLigne(
              c,
              etat !== "suspendue"
                ? etat
                : c.geleeParRecompte
                  ? "suspendue_recompte"
                  : c.rejetBancaire
                    ? "suspendue_paiement"
                    : etat,
              `h${hors.length}`,
            ),
            nature: "Prime exceptionnelle",
            prime: true,
          }),
        );
      else if (c.autofactureNumero && (c.statut === "due" || c.statut === "versee"))
        hors.push(
          suivie(c, {
            ...vueLigne(
              c,
              etat !== "suspendue"
                ? etat
                : c.geleeParRecompte
                  ? "suspendue_recompte"
                  : c.rejetBancaire
                    ? "suspendue_paiement"
                    : etat,
              `h${hors.length}`,
              e.paiementsIntegraux,
              {},
              e.echeancesContrat,
              e.echeancesFigees,
            ),
            nature: "Prime exceptionnelle",
            prime: true,
          }),
        );
      continue;
    }
    if (c.presentationId === null || !propres.has(c.presentationId)) continue;
    const sansDate = !!e.examenIllisible || !!e.presentationsSuspendues?.has(c.presentationId);
    parPresentation.set(c.presentationId, [
      ...(parPresentation.get(c.presentationId) ?? []),
      suivie(c, {
        ...vueLigne(
          c,
          etat === "suspendue" && c.rejetBancaire ? "suspendue_paiement" : etat,
          `c${parPresentation.get(c.presentationId)?.length ?? 0}`,
          e.paiementsIntegraux,
          verificationDe(
            c,
            etat,
            e.examen,
            e.maintenant,
            e.paiementsIntegraux,
            e.paiementsClient,
            e.echeancesVerification ?? e.echeancesContrat,
            e.echeancesFigees,
          ),
          e.echeancesContrat,
          e.echeancesFigees,
        ),
        ...pourquoiDe(c, sansDate),
      }),
    ]);
  }

  // Lecture tronquée : une autofacture pourrait être coupée, aucun montant de parrainage n'est donné.
  for (const [numero, ls] of e.tronque ? [] : parrainages) {
    // Jamais « suspendue » ni montant d'une part contestée : cela révélerait un litige chez le
    // client du filleul. Les parts réglées et les parts dues sont présentées séparément.
    const versees = ls.filter((l) => l.statut === "versee" && l.verseeAt);
    // Même silence pour une présentation en examen ou non retenue (celle du filleul) : la part n'est ni dite ni
    // comptée ici, comme le virement à venir qui l'écarte déjà. Aucune phrase de vérification pour le parrain.
    const dues = ls.filter(
      (l) =>
        l.statut === "due" &&
        l.litigeDepuis === null &&
        !(l.presentationId !== null && e.presentationsSuspendues?.has(l.presentationId)),
    );
    const d = new Date(Math.min(...ls.map((l) => emission(l).getTime())));
    const somme = (xs: CommissionLue[]) => xs.reduce((s, l) => s + (l.montantCents ?? 0), 0);
    if (versees.length > 0 && somme(versees) !== 0)
      hors.push({
        cle: `p${hors.length}`,
        nature: "Parrainage",
        montantCents: somme(versees),
        etat: "versee",
        numeroFacture: numero,
        factureLe: d,
        echeanceLe: null,
        verseeLe: new Date(Math.max(...versees.map((l) => l.verseeAt!.getTime()))),
        numeroAvoir: null,
      });
    if (dues.length > 0 && somme(dues) !== 0)
      hors.push({
        cle: `p${hors.length}`,
        nature: "Parrainage",
        montantCents: somme(dues),
        etat: "facturee",
        numeroFacture: numero,
        factureLe: d,
        echeanceLe:
          e.echeancesFigees?.get(numero) ??
          e.echeancesContrat?.get(numero) ??
          echeancePaiement(d, e.paiementsIntegraux?.get(numero)),
        verseeLe: null,
        numeroAvoir: null,
        // Examen illisible : une de ces parts peut être en examen. Aucune raison n'est dite.
        ...(e.examenIllisible ? { versementSansDate: true as const } : {}),
      });
  }

  const entreprises: EntrepriseVue[] = [];
  for (const [i, p] of e.presentations.entries()) {
    const r = resa.get(p.id);
    const etat = etatPourApporteur(
      p,
      e.maintenant,
      reservationPourAffichage(p.recueAt, r) ?? undefined,
    );
    if (!etat) continue;
    // Terme passé mais rendez-vous à trancher : l'échéance est suspendue, l'entreprise reste réservée.
    const suspendue = etat.etat === "expiree" && !!r;
    const pris = (etat.etat === "reservee" || suspendue) && (e.rendezVousPris?.has(p.id) ?? false);
    const affiche = pris
      ? "reservee"
      : e.nouvelEspace
        ? etatAvantReponse(etat.etat, p.contactEnvoyeAt, pris)
        : etat.etat;
    const jusquAu = pris && suspendue ? null : etat.jusquAu;
    // La résiliation coupe la protection d'une entreprise confirmée à la date d'effet : son droit reste.
    const finContrat = p.apporteur?.resilieAt ?? null;
    const droitGarde =
      !r &&
      p.statut === "terminee" &&
      !!p.confirmeeAt &&
      !!finContrat &&
      !!p.protegeeJusquAt &&
      p.protegeeJusquAt.getTime() >= finContrat.getTime();
    entreprises.push({
      cle: `e${i}`,
      denomination: p.denomination,
      presenteeLe: p.recueAt,
      etat: affiche,
      // Une date seulement si elle vient de `PresentationReservation` (jamais des 6 mois de `protegeeJusquAt`).
      reserveeJusquAu: r && affiche === "reservee" ? jusquAu : null,
      // La date de l'état, la même que « Vos déclarations » (seulement avec une ligne de réservation).
      jusquAu: r ? jusquAu : null,
      // Même calcul que « Vos déclarations » (jours de Paris, côté serveur).
      joursRestants: r && !pris ? (etat.joursRestants ?? null) : null,
      ...(pris ? { rendezVousPris: true as const } : {}),
      ...(droitGarde ? { droitGarde: true as const } : {}),
      valideeLe: r?.valideeAt ?? null,
      commissions: parPresentation.get(p.id) ?? [],
    });
  }

  const pieces = new Map<string, PieceVue>();
  for (const c of mes) {
    if (c.autofactureNumero && c.statut !== "annulee")
      pieces.set(c.autofactureNumero, {
        numero: c.autofactureNumero,
        genre: "facture",
        le: new Date(
          Math.min(
            pieces.get(c.autofactureNumero)?.le?.getTime() ?? Infinity,
            emission(c).getTime(),
          ),
        ),
      });
    if (c.avoirNumero && !c.parrainage)
      pieces.set(c.avoirNumero, { numero: c.avoirNumero, genre: "avoir", le: null });
  }

  // Ligne payée sur la facture de la personne : SON numéro et l'échéance fixée, jamais notre référence.
  const commeSaFacture = (c: CommissionVue): CommissionVue => {
    if (!estFactureRecue(c.numeroFacture)) return c;
    const r = e.recues?.get(c.numeroFacture!);
    return {
      ...c,
      numeroFacture: r?.numero ?? null,
      factureLe: c.factureLe && (r?.dateFacture ?? c.factureLe),
      echeanceLe: c.echeanceLe && (r?.echeanceLe ?? c.echeanceLe),
      factureRecue: true,
    };
  };

  // Lecture tronquée : une autofacture pourrait être coupée, aucun montant de virement n'est donné.
  const aVenir = e.tronque
    ? []
    : virements(
        mes,
        e.regimeTva,
        e.regimes,
        e.paiementsIntegraux,
        e.presentationsSuspendues,
        e.echeancesContrat,
        e.echeancesFigees,
      );
  const faits = e.versementMensuel
    ? new Map(
        aVenir.map((v) => [
          v.numero,
          {
            paiement: e.versementMensuel!.paiements.get(v.numero) ?? v.factureLe,
            echeance: e.recues?.get(v.numero)?.echeanceLe ?? v.echeanceLe,
            auDix: !!e.echeancesContrat?.has(v.numero),
            verifiees: e.versementMensuel!.verifiees?.get(v.numero),
            dues: e.versementMensuel!.dues?.get(v.numero),
          },
        ]),
      )
    : null;
  const groupes = faits
    ? groupesDeVersement(
        aVenir.map((v) => ({ ...faits.get(v.numero)!, htCents: v.montants?.htCents ?? null })),
        e.maintenant,
      )
    : null;

  return {
    ...(groupes
      ? {
          versementMensuel: {
            auDix: e.versementMensuel!.auDix,
            resume: groupes.map((g) => phraseDuGroupe(g, eurosDeResume)),
            prochain: premierVersement(groupes),
          },
        }
      : {}),
    entreprises: entreprises.map((x) => ({ ...x, commissions: x.commissions.map(commeSaFacture) })),
    horsEntreprise: hors.map(commeSaFacture),
    virements: aVenir
      .map((v) => {
        if (!faits) return v;
        const f = faits.get(v.numero)!;
        const premier = groupes?.[0];
        return {
          ...v,
          versement: quandVerse(f, e.maintenant).phrase,
          ...(premier && estDuVersement(premier, f, e.maintenant)
            ? { duProchain: true as const }
            : {}),
        };
      })
      .map((v) => {
        if (!estFactureRecue(v.numero)) return v;
        const r = e.recues?.get(v.numero);
        return {
          ...v,
          numero: r?.numero ?? v.numero,
          factureLe: r?.dateFacture ?? v.factureLe,
          echeanceLe: r?.echeanceLe ?? v.echeanceLe,
          factureRecue: true as const,
        };
      }),
    // Aucune pièce à télécharger pour une facture reçue : la route ne sert que notre série.
    pieces: [...pieces.values()]
      .filter((p) => !estFactureRecue(p.numero))
      .sort(
        (a, b) =>
          (a.genre === b.genre ? 0 : a.genre === "facture" ? -1 : 1) ||
          (b.le?.getTime() ?? 0) - (a.le?.getTime() ?? 0),
      ),
    tronque: e.tronque,
  };
}
