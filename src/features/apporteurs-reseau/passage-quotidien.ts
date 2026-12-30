/**
 * Réseau d'apporteurs (démarrage manuel) — le PASSAGE QUOTIDIEN.
 *
 * Planifié sur la file `apporteur-crons` (job `reseau-quotidien`). Sept étapes, chacune
 * isolée (une étape en échec n'empêche pas les suivantes) et rejouable (toute écriture est
 * conditionnelle, tout e-mail a une clé « une fois ») :
 *
 *   (a) confirmation réputée acquise, 30 jours après la prise de contact (art. 3.2) ;
 *   (b) au terme de la protection, prolongation UNIQUE de 3 mois si un fait de la Société
 *       le justifie (art. 3.4 al. 3), sinon `terminee` ;
 *   (c) une commission par COMMANDE soldée d'une entreprise protégée à la date de commande,
 *       plus la part du parrain dans les 6 mois de la signature du filleul ;
 *   (c bis) autofacturation : une autofacture par apporteur pour ses commissions dues pas encore
 *       facturées (`facturation.ts`) — aussi lancée TOUTES LES HEURES avec (c), par le job
 *       `reseau-facturation` (`passerFacturationApporteurs`) ;
 *   (d) vigilance : libère les commissions en attente dès que les pièces sont là, demande
 *       les pièces, relance tous les 15 jours (trois au plus), alerte Williams d'un dépôt à
 *       vérifier, et demande le renouvellement 15 jours avant l'échéance ;
 *   (e) « commande signée » à l'apporteur, une fois par devis accepté (sans montant) ;
 *   (f) rappel du dossier non complété : J+3 puis J+7 après l'envoi du lien, jamais au-delà ;
 *   (g) règle par rendez-vous (lot 4) : une présentation qui porte une ligne de RÉSERVATION n'est
 *       JAMAIS confirmée par le silence (étape (a)) ; son échéance, à la fin des 60 jours, est
 *       l'étape « reservations-echues ». Sans ligne de réservation, rien ne change : l'interrupteur
 *       `APPORTEURS_VALIDATION_RDV` n'est pas lu ici, il ne sert qu'à CRÉER une réservation.
 *
 * Les DÉCISIONS sont dans `regles.ts` (pures, testées) ; ce module lit et écrit.
 */

// ⚠️ Tourne dans le WORKER (tsx, hors Next) : aucun `server-only` ici ni dans ce que ce
// module importe (verrouillé par `le-worker-n-importe-pas-server-only.spec.ts`).

import { etapeSuiteAccueil } from "./etapes-accueil/accueil";
import { etapeFrequenceEmails } from "./etapes-accueil/frequence";
import { suiteAccueilActive } from "./interrupteur-suite-accueil";
import { ajouterJoursOuvres } from "@/lib/jours-ouvres";
import { FACTURE_HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";
import { prisma } from "@/lib/prisma";
import { createHash } from "node:crypto";

import { decryptPii } from "@/lib/pii-crypto";
import { sirenValide } from "@/lib/siret";
import { sirenNormalise } from "@/server/equipe/demandes/recoupement-apporteur";
import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { enqueueEmail } from "@/server/queue/queues";

import {
  demanderVigilance,
  dejaEnvoye,
  libererSiPiecesValides,
  piecesVigilanceValides,
  relancerVigilance,
  statutApresVigilance,
} from "./commissions";
import {
  alerterDeclarationsSansReponse,
  annoncerAttribution,
  dateEnClair,
} from "./attribution-annonce";
import { etapeAAppeler } from "./a-appeler-passage";
import { alerteInterne } from "./alerte-interne";
import { avertirDemandesExpirees } from "./changement-iban";
import {
  alerterAnnulationsNonQualifiees,
  constaterAnnulations,
  validerAnnulationsAxion,
} from "./annulations-rendez-vous";
import { clesQuiNeRetiennentPlus, lirePropositionsOuvertes } from "./propositions-ouvertes";
import { horsGesteCommercial } from "./geste-commercial";
import { etapeConstatPrimes } from "./constat-primes-etape";
import { etapePublicationProgrammee } from "./challenge-publication-programmee";
import { etapeFactureRecue } from "./etape-facture-recue";
import { etapeAccueilPremiersPas, etapeConstatFranchissement } from "./premiers-pas-etapes";
import { etapeAnnonceChallenge } from "./etape-annonce-challenge";
import { rafraichirAuChangementDeJour } from "./challenge-public-rafraichir";
import { etapeEnveloppes } from "./enveloppes-etape";
import { etapePurgeRgpd } from "./purge-rgpd-etape";
import { alerterConflitRattrapage, rattrapageEnConflit } from "./conflit-rattrapage";
import { envoyer } from "./envois";
import { auDixPourEmail } from "./echeance-contrat";
import { envoyerFinReservation, envoyerRappelDixJours } from "./emails-reservation";
import { passerFileAttente } from "./file-attente";
import { priseEnChargeSocieteOccupe, type DbSociete } from "./occupation";
import { lireFenetrePage, type DbFenetre } from "./fenetre-page";
import { passerPrisesEnCharge } from "./prise-en-charge-societe";
import { noterDocumentsRemis } from "./annexes-versions";
import { annexesDeLEnvoiDuLien } from "./documents-joints";
import { renvoyerEmailsArgentManques } from "./envoi-argent";
import {
  enregistrerReservation,
  lireReservations,
  REGLES_AVEC_RENDEZ_VOUS,
  tableAbsente,
} from "./reservation-presentation";
import { lireAvenantsEnregistres } from "./avenant/depot";
import {
  basculeVersRendezVous,
  dateEffetAvenant,
  sansAvenantGarantie,
  DELAI_MINIMAL_BASCULE_JOURS,
  finDeProtectionRendezVous,
  optionsFenetre,
  reservationOccupe,
} from "./regle-attribution";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { reprendreRendezVousDuJourDEffet } from "./rapprochement-rendez-vous";
import { lireRendezVousADecider } from "./validation-rendez-vous";
import { facturerCommissionsDues } from "./facturation";
import { basculerRegimesDuJour } from "./regime-tva";
import { figerPiecesManquantes } from "./tva-pieces";
import { alerterRealisationsEnAttente } from "./alerte-realisation";
import { alerterPiecesVigilanceDeposees } from "./alerte-vigilance";
import {
  AVANT_2_6,
  attributaireDeLaCommande,
  couvreToutLEntreprise,
  lireAAttribuerEnAttente,
  lireDecisionsAAttribuer,
  lireEtablissements,
  relanceAttributionDue,
  lireSiretsDevis,
  ouvrirAAttribuer,
  siretDeLaCommande,
  siretNet,
  siretValide,
  type Etablissement,
} from "./etablissement-presentation";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { reprendreApresAvoirsClients } from "./avoir-client";
import {
  etatExamenDansTransaction,
  examenDisponible,
  verrouillerDemandes,
} from "./examen-commission";
import { regenererAvoirsSansPiece } from "./manquement";
import { alerterHorsGrille } from "./hors-grille";
import { passerAlertesVersement } from "./versement-alertes";
import { controlerRegistreApporteurs } from "./controle-registre";
import { entrepriseApporteurBloquee } from "./registre-apporteur-actif";
import { completerRegistresManquants } from "./registre-presentation";
import { commissionJourneeIaSelonGrille } from "./journee-ia-grille";
import { chiffrerPiecesEnClair } from "./pieces-chiffrement";
import {
  commandeRenduePourLaLigne,
  commandesSoldees,
  ligneNeutralisee,
  PREFIXE_PALIER_COMPLEMENT,
  soldeDesLignesLiees,
} from "./commandes";
import { PREFIXE_PALIER_REPRISE } from "./resiliation";
import { idsPriseDeContactRebondie } from "./rebonds";
import { verifierIntegriteContrats } from "./passage-integrite-contrats";
import { urlDossier } from "./jeton";
import { rattraperPagesEquipeApporteurs } from "./page-equipe-retrait";
import {
  executerResiliationsEchues,
  lireAttributionsMaintenues,
  renvoyerEmailsEffetManques,
  renvoyerEmailsNotificationManques,
} from "./resiliation";
import { alerteSurveillance } from "./surveillance-passages";
import { signalerErreurReseau } from "./signaler";
import {
  ajouterJours,
  ajouterMois,
  finDuNiemeJourParis,
  htLignesRecurrentesRestantesCents,
  plafondBaseCommissionnableCents,
  calculerCommissionSelonGrilleAvecRegle,
  analyserLignesConference,
  regleApresPlafond,
  grilleDeLaCommande,
  MESSAGE_GRILLE_INCONNUE,
  DEVELOPPEMENT_WEB_COMMISSIONNE_DEPUIS,
  versionContratSignee,
  type CalculCommission,
  type RegleAppliquee,
  commandeCouverte,
  debutDeLIntervalle,
  CONFIRMATION_TACITE_JOURS,
  dateConfirmationTaciteAvecContact,
  dateConfirmationTaciteSansContact,
  finDeProtection,
  motifDeProlongation,
  PARRAINAGE_MOIS,
  PRISE_DE_CONTACT_JOURS,
  partParrainage,
  PROLONGATION_FAITS_RECENTS_JOURS,
  PROLONGATION_MOIS,
  type ActiviteCommission,
} from "./regles";
import { nomErreurNeutre } from "./nom-erreur-neutre";
import { lireReceptionsAppel } from "./reception-appel";
import { PREFIXE_JOB_RAPPEL_DOSSIER, dernierJourDuLien, jjmmParis } from "./expiration-lien";

/** Renouvellement de l'attestation de vigilance : tant de jours avant son échéance. */
export const RENOUVELLEMENT_VIGILANCE_JOURS = 15;
/** Alerte interne : une réservation sans rendez-vous ni proposition, à ce nombre de jours (ou moins) du terme. */
export const ALERTE_SANS_RDV_JOURS_AVANT_TERME = 10;
/** E5 : une proposition de rendez-vous qui attend depuis plus de ce nombre de jours ouvrés alerte Williams. */
export const ALERTE_PROPOSITION_JOURS_OUVRES = 5;
/** L3b : une réservation échue depuis moins de ce nombre de jours voit son alerte rattrapée si elle a échoué. */
const RATTRAPAGE_ALERTE_ECHUE_JOURS = 7;
/** L5 : une annonce de validation n'est relancée que si la validation date de moins de ce nombre de jours ouvrés. */
const RELANCE_ANNONCE_JOURS_OUVRES = 5;
/** L7 : au plus ce nombre de maillons suivis dans la chaîne des devis remplacés. */
const MAILLONS_DEVIS_MAX = 10;

/**
 * Client SANS SIREN sur sa fiche, SIREN tiré du SIRET (devis, sinon fiche) : une commande soldée
 * AVANT cette date (19/12/2026 à 0 h, heure de Paris) n'ouvre jamais de commission automatique, elle
 * passe « à attribuer » (ces commandes n'étaient pas lues avant). Soldée à partir de cette date :
 * règle normale. Date de solde inconnue (une facture sans `paidAt`) : traitée comme antérieure.
 */
export const SIREN_PAR_SIRET_COMMISSIONNE_DEPUIS = new Date("2026-12-18T23:00:00.000Z");

/** Transaction de la commission contrôlée : le verrou d'abord, puis des lectures fraîches. */
const OPTIONS_READ_COMMITTED = { isolationLevel: "ReadCommitted" } as const;

/**
 * Naissance d'une commission SOUS VERROU : verrou du SIREN d'abord, puis verrou partagé des demandes qui portent la
 * présentation (`verrouillerDemandes`), PUIS relecture de l'état de l'appel et de la présentation, puis écriture, dans
 * la même transaction. Une clôture « ne pas retenir » qui prend le verrou exclusif de la demande attend la fin de cette
 * transaction, ou est déjà visible ici : rien ne naît sur une présentation non retenue ou démentie. Ordre constant
 * (SIREN, puis demandes) : jamais de croisement avec l'autofacturation (série, puis demandes) ni avec la clôture.
 * Rend `"ecartee"` quand rien n'a été écrit.
 */
export async function ecrireSousVerrouDeLAppel(
  presentation: { id: string; siren: string },
  examen: boolean,
  ecrire: (tx: Pick<typeof prisma, "commissionApporteur">) => Promise<unknown>,
): Promise<"ecrite" | "ecartee"> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${presentation.siren}`}))`;
    if (await presentationEcarteeSousVerrou(tx, presentation.id, examen)) return "ecartee" as const;
    await ecrire(tx);
    return "ecrite" as const;
  }, OPTIONS_READ_COMMITTED);
}

/**
 * La lecture de l'état de l'examen d'un appel est impossible (panne autre qu'une table ou colonne absente). Ne concerne
 * que la présentation lue : l'étape des commissions la met en attente (rien n'est versé ni créé pour elle) et continue.
 */
export class LectureExamenImpossible extends Error {
  constructor(cause: unknown) {
    super("lecture de l'examen impossible", { cause });
    this.name = "LectureExamenImpossible";
  }
}

/** Sous le verrou du SIREN : verrou des demandes, puis l'appel est-il non retenu, ou la présentation démentie ? */
async function presentationEcarteeSousVerrou(
  tx: Pick<
    typeof prisma,
    | "$queryRaw"
    | "presentationEntreprise"
    | "teamMemberDemande"
    | "teamMemberDemandeAppel"
    | "apporteurAffectationForcee"
  >,
  presentationId: string,
  examen: boolean,
): Promise<boolean> {
  if (examen) {
    let e: Awaited<ReturnType<typeof etatExamenDansTransaction>>;
    try {
      await verrouillerDemandes(tx, [presentationId]);
      e = await etatExamenDansTransaction(tx, [presentationId]);
    } catch (err) {
      throw new LectureExamenImpossible(err);
    }
    if (e.nonRetenues.has(presentationId)) return true;
  }
  const rel = await tx.presentationEntreprise.findUnique({
    where: { id: presentationId },
    select: { statut: true },
  });
  return !rel || rel.statut === "dementie";
}

/** « Commande signée » : on ne regarde que les devis acceptés dans cette fenêtre. */
export const FENETRE_COMMANDE_SIGNEE_JOURS = 30;

/** Rappel du dossier : jours après l'envoi du lien (J+3, J+7) et fenêtre au-delà de laquelle on se tait. */
export const RAPPEL_DOSSIER_JOURS = [3, 7] as const;
export const RAPPEL_DOSSIER_FIN_JOURS = 14;

/**
 * Quel rappel est dû, d'après l'âge du lien ? 1 = de J+3 à J+7, 2 = de J+7 à J+14,
 * `null` avant J+3 et après J+14 (un lien resté sans suite depuis longtemps n'est pas relancé).
 */
export function rappelDossierDu(lienEnvoyeAt: Date, maintenant: Date): 1 | 2 | null {
  const jours = (maintenant.getTime() - lienEnvoyeAt.getTime()) / 86_400_000;
  if (jours >= RAPPEL_DOSSIER_FIN_JOURS || jours < RAPPEL_DOSSIER_JOURS[0]) return null;
  return jours >= RAPPEL_DOSSIER_JOURS[1] ? 2 : 1;
}

/** Préfixe de la clé d'envoi d'un rappel : ces envois ne sont JAMAIS l'origine d'un délai. */
export { PREFIXE_JOB_RAPPEL_DOSSIER } from "./expiration-lien";

export interface EnvoiLienDossier {
  id: string;
  sentAt: Date | null;
  jobId: string | null;
  bounceType: string | null;
}

/**
 * Le rappel du dossier à envoyer maintenant, ou `null`. Décision PURE.
 * L'origine du délai est le dernier lien ENVOYÉ (premier envoi ou renvoi à la main), jamais
 * un rappel : sans cela chaque rappel remettrait l'horloge à zéro et bouclerait (J+3, J+6, …).
 */
export function rappelDossierAEnvoyer(
  envois: readonly EnvoiLienDossier[],
  maintenant: Date,
): { origineId: string; rappel: 1 | 2; jobId: (apporteurId: string) => string } | null {
  const origines = envois
    .filter((e) => e.sentAt !== null && !(e.jobId ?? "").startsWith(PREFIXE_JOB_RAPPEL_DOSSIER))
    .sort((a, b) => b.sentAt!.getTime() - a.sentAt!.getTime());
  const origine = origines[0];
  if (!origine?.sentAt || origine.bounceType === "hard") return null;
  const rappel = rappelDossierDu(origine.sentAt, maintenant);
  if (rappel === null) return null;
  return {
    origineId: origine.id,
    rappel,
    jobId: (apporteurId) =>
      `${PREFIXE_JOB_RAPPEL_DOSSIER}${apporteurId}-${origine.id}-j${RAPPEL_DOSSIER_JOURS[rappel - 1]}`,
  };
}

export interface BilanPassageReseau {
  confirmeesTacites: number;
  prolongees: number;
  terminees: number;
  commissionsCreees: number;
  partsParrainage: number;
  liberees: number;
  autofacturesEmises: number;
  commissionsFacturees: number;
  autofacturesEcartees: number;
  vigilancesDemandees: number;
  relancesVigilance: number;
  alertesPiecesVigilance: number;
  commandesSigneesAnnoncees: number;
  rappelsDossier: number;
  /** Rappels J+3 / J+5 de l'e-mail « après notre échange » partis à ce passage. */
  rappelsApresEchange?: number;
  /** Règle par rendez-vous : réservations arrivées à échéance sans rendez-vous (lot 4). */
  reservationsEchues: number;
  /** File d'attente (art. 3.5) : premiers rangs informés, déclarations effacées, éteintes (12 mois) à ce passage. */
  fileAttenteInformes?: number;
  fileAttenteEffacees?: number;
  fileAttenteEteintes?: number;
  /** Prise en charge Société (art. 3.5) : échues (60 jours sans rendez-vous), prolongées (une fois) et terminées (protection non prolongée). */
  prisesEnChargeEchues?: number;
  prisesEnChargeProlongees?: number;
  prisesEnChargeTerminees?: number;
  /** Alertes internes « réservation sans rendez-vous, terme proche » parties à ce passage. */
  reservationsBientotEchues: number;
  /** E5 : alertes internes « proposition en attente depuis plus de 5 jours ouvrés » parties. */
  propositionsEnAttente: number;
  /** Échéances suspendues : un rendez-vous pris pendant la réservation reste à trancher. */
  echeancesSuspendues: number;
  /** Présentations en attente passées de l'ancienne règle à la règle du rendez-vous. */
  basculees: number;
  /** Présentations en attente NON basculées (terme dépassé ou prise de contact en erreur), signalées : total « à ce jour » (une même présentation est recomptée à chaque passage tant qu'elle reste en attente). */
  basculeesEcartees: number;
  /** Entreprises validées par une commande signée pendant la réservation. */
  validationsParCommande: number;
  erreurs: number;
}

// ── Décisions pures (testées) ────────────────────────────────────────────

export interface PresentationProtegee {
  id: string;
  apporteurId: string;
  siren: string;
  denomination: string;
  recueAt: Date;
  confirmeeAt: Date | null;
  protegeeJusquAt: Date | null;
  /** Statut réel de la présentation (facultatif : les fixtures d'avant le lot 4 n'en portent pas). */
  statut?: string;
  /**
   * Règle par rendez-vous : la réservation NON VALIDÉE de la présentation. Elle couvre une commande
   * signée jusqu'à son terme, que la présentation soit encore `reservee`, échue ou résiliée (art.
   * 12.3 : la résiliation ramène ce terme à sa date). `null`/absent : présentation d'avant la règle,
   * ou déjà validée (elle est alors jugée sur sa seule protection).
   */
  reservation?: { reserveeJusquAt: Date; statut: string; echueAt?: Date | null } | null;
  /**
   * Réception de la demande `appel_v4` d'où la présentation est née par un contact déclaré à temps
   * (`lireReceptionsAppel`) : une commande signée entre la réception et la déclaration est couverte. Absente : aucune.
   */
  receptionDemandeAppel?: Date | null;
}

/** La présentation qui couvre une commande : la plus ancienne reçue, s'il y en a plusieurs. */
export function presentationQuiCouvre<T extends PresentationProtegee>(
  candidates: readonly T[],
  signeeAt: Date,
  /**
   * L7 : date d'émission du devis. Lue pour une réservation non validée seulement : à la signature
   * (validation) comme au paiement (commission d'une présentation non confirmée).
   */
  devisEmisAt?: Date | null,
): T | null {
  const couvrantes = candidates.filter((p) =>
    commandeCouverte({
      signeeAt,
      recueAt: p.recueAt,
      confirmee: p.confirmeeAt !== null,
      protegeeJusquAt: p.protegeeJusquAt,
      reservation: p.reservation ?? null,
      devisEmisAt: devisEmisAt ?? null,
      receptionDemandeAppel: p.receptionDemandeAppel ?? null,
    }),
  );
  couvrantes.sort((a, b) => a.recueAt.getTime() - b.recueAt.getTime());
  return couvrantes[0] ?? null;
}

/**
 * Contrat 2.6 : la présentation à qui revient la commande de l'établissement `siret` (source
 * unique : `siretDeLaCommande`). Les couvrantes à la date de la commande, puis la règle par
 * établissement (`attributaireDeLaCommande`). « À attribuer » : jamais de perte silencieuse. Pur.
 */
export function presentationPourEtablissement<T extends PresentationProtegee>(
  candidates: readonly T[],
  etablissements: ReadonlyMap<string, Etablissement>,
  signeeAt: Date,
  siret: string | null,
  /**
   * L7 : date d'émission du devis. Lue pour une réservation non validée seulement : à la signature
   * (validation) comme au paiement (commission d'une présentation non confirmée).
   */
  devisEmisAt?: Date | null,
  /** E9b : présentations dont une fenêtre de page rend ce devis inopposable (sa date d'émission est ignorée). */
  devisInopposablePour?: ReadonlySet<string>,
): { presentation: T } | { aAttribuer: true; candidats: T[] } | null {
  const couvrantes = candidates
    .filter((p) =>
      commandeCouverte({
        signeeAt,
        recueAt: p.recueAt,
        confirmee: p.confirmeeAt !== null,
        protegeeJusquAt: p.protegeeJusquAt,
        reservation: p.reservation ?? null,
        devisEmisAt: devisInopposablePour?.has(p.id) ? null : (devisEmisAt ?? null),
        receptionDemandeAppel: p.receptionDemandeAppel ?? null,
      }),
    )
    .map((p) => ({ p, recueAt: p.recueAt, etablissement: etablissements.get(p.id) ?? AVANT_2_6 }));
  const r = attributaireDeLaCommande(couvrantes, siret);
  if (!r) return null;
  if ("aAttribuer" in r) return { aAttribuer: true, candidats: r.candidats.map((c) => c.p) };
  return { presentation: r.presentation.p };
}

/** La commande tombe-t-elle dans les 6 mois du parrainage (contrat art. 4.6) ? */
export function dansFenetreParrainage(filleulSigneAt: Date, commandeSigneeAt: Date): boolean {
  const t = commandeSigneeAt.getTime();
  return (
    t >= filleulSigneAt.getTime() && t <= ajouterMois(filleulSigneAt, PARRAINAGE_MOIS).getTime()
  );
}

/** Date de commande d'une facture : l'acceptation du devis, sinon l'émission. */
export function dateDeCommande(f: {
  devis: { acceptedAt: Date | null } | null;
  emiseAt: Date | null;
}): Date | null {
  return f.devis?.acceptedAt ?? f.emiseAt ?? null;
}

// ── Le passage ───────────────────────────────────────────────────────────

/** Étapes du passage, dans l'ordre. `facturation` = celles du job HORAIRE. */
type NomEtape =
  | "presentations"
  | "bascule-regle-rendez-vous"
  | "reprise-rendez-vous-avenant"
  | "confirmation-tacite"
  | "terme"
  | "accueil-premiers-pas"
  | "commissions"
  | "constat-primes"
  | "primes-sur-facture"
  | "constat-franchissement"
  | "avoirs-clients"
  | "appels-non-retenus"
  | "autofacturation"
  | "vigilance"
  | "alerte-pieces-vigilance"
  | "commande-signee"
  | "annulations-rendez-vous"
  | "reservations-sans-rendez-vous"
  | "reservations-echues"
  | "prises-en-charge"
  | "file-attente"
  | "relances-apres-echange"
  | "rappels-dossier"
  | "a-appeler"
  | "chiffrement-pieces"
  | "avoirs-sans-piece"
  | "hors-grille"
  | "realisations-en-attente"
  | "declarations-sans-reponse"
  | "purge-rgpd"
  | "commandes-a-attribuer"
  | "resiliations-echues"
  | "integrite-contrats"
  | "controle-registre"
  | "registre-presentations"
  | "emails-effet-resiliation"
  | "emails-notification-resiliation"
  | "emails-argent-a-renvoyer"
  | "pages-equipe-fin-contrat"
  | "pages-provisoires"
  | "pages-provisoires-masquees"
  | "annonce-moteurs"
  | "fiches-departement"
  | "pages-equipe-invitations"
  | "pages-equipe-rappels"
  | "a-verifier-en-retard"
  | "publication-programmee"
  | "annonce-challenge"
  | "codes-carte"
  | "demandes-compte-expirees"
  | "enveloppes"
  | "versement-mensuel"
  | "suite-accueil"
  | "frequence-emails";

const ETAPES_FACTURATION: readonly NomEtape[] = [
  "commissions",
  "avoirs-clients",
  "autofacturation",
  "avoirs-sans-piece",
];

function bilanVide(): BilanPassageReseau {
  return {
    confirmeesTacites: 0,
    prolongees: 0,
    terminees: 0,
    commissionsCreees: 0,
    partsParrainage: 0,
    liberees: 0,
    autofacturesEmises: 0,
    commissionsFacturees: 0,
    autofacturesEcartees: 0,
    vigilancesDemandees: 0,
    relancesVigilance: 0,
    alertesPiecesVigilance: 0,
    commandesSigneesAnnoncees: 0,
    rappelsDossier: 0,
    reservationsEchues: 0,
    fileAttenteInformes: 0,
    fileAttenteEffacees: 0,
    fileAttenteEteintes: 0,
    prisesEnChargeEchues: 0,
    prisesEnChargeProlongees: 0,
    prisesEnChargeTerminees: 0,
    reservationsBientotEchues: 0,
    propositionsEnAttente: 0,
    echeancesSuspendues: 0,
    basculees: 0,
    basculeesEcartees: 0,
    validationsParCommande: 0,
    erreurs: 0,
  };
}

async function passer(
  maintenant: Date,
  seulement: readonly NomEtape[] | null,
): Promise<BilanPassageReseau> {
  const bilan = bilanVide();
  const etapes: Array<[NomEtape, () => Promise<void>]> = [
    // Lot L1b (en PREMIER : les étapes suivantes ne traitent plus l'apporteur comme « signe » le jour de l'effet) : la résiliation notifiée prend effet à sa date (préavis de 30 jours en 11.1).
    ["resiliations-echues", async () => void (await executerResiliationsEchues(maintenant))],
    // pt 9 : l'e-mail de prise d'effet qui n'est pas parti est renvoyé (idempotent, clé de journal).
    ["emails-effet-resiliation", async () => void (await renvoyerEmailsEffetManques(maintenant))],
    // L'e-mail de NOTIFICATION d'une résiliation qui n'est pas parti est renvoyé (même clé de journal : aucun doublon).
    [
      "emails-notification-resiliation",
      async () => void (await renvoyerEmailsNotificationManques(maintenant)),
    ],
    // Facture de commission dont l'e-mail n'a pas pu être mis en file : renvoi (même clé de journal, mêmes pièces).
    ["emails-argent-a-renvoyer", async () => void (await renvoyerEmailsArgentManques(maintenant))],
    // Lot 39, PR 5 : rattrapage idempotent des pages « Équipe » (apporteur résilié ou retiré du réseau, laissée par un
    // ancien worker) + alerte à Will (rien n'est supprimé) quand l'échéance de 30 jours est passée.
    [
      "pages-equipe-fin-contrat",
      async () => void (await rattraperPagesEquipeApporteurs(maintenant)),
    ],
    // Page provisoire : filet des créations manquées à la contresignature (éteint par défaut : `equipe.page_provisoire`).
    [
      "pages-provisoires",
      async () => {
        const { rattraperPagesProvisoires } = await import("./page-provisoire");
        // Le worker n'a pas de contexte de requête : revalidation par la route interne.
        const { revaliderFicheDepuisLeWorker } = await import("@/lib/equipe/revalider-distant");
        await rattraperPagesProvisoires(maintenant, async (slug, extras) =>
          revaliderFicheDepuisLeWorker(slug, extras),
        );
      },
    ],
    // Fiche locale par département : filet des fiches manquantes, 5 départements par passage (éteint par défaut :
    // `equipe.fiches_departement`). APRÈS les pages provisoires : ce sont elles qui désignent les départements.
    [
      "fiches-departement",
      async () => {
        const { demanderFichesManquantes } =
          await import("@/server/equipe/fiche-departement/filet");
        await demanderFichesManquantes();
      },
    ],
    // Page provisoire masquée (préavis, accord retiré, dossier plus contresigné) : point de carte retiré, cache de la carte expiré.
    [
      "pages-provisoires-masquees",
      async () => {
        const { masquerPagesProvisoiresInvisibles } = await import("./page-provisoire");
        const { revaliderFicheDepuisLeWorker } = await import("@/lib/equipe/revalider-distant");
        await masquerPagesProvisoiresInvisibles(maintenant, async (slug, extras) =>
          revaliderFicheDepuisLeWorker(slug, extras),
        );
      },
    ],
    // Pages d'équipe en ligne jamais annoncées à IndexNow et Bing : 100 au plus, en un seul envoi (éteint avec
    // `equipe.signalement_moteurs`). APRÈS le masquage : une page masquée ce matin n'est pas annoncée.
    [
      "annonce-moteurs",
      async () => {
        const { rattraperAnnonces } = await import("@/server/equipe/annonce-moteurs");
        await rattraperAnnonces(maintenant);
      },
    ],
    // [B3b] Invitation à créer sa page : filet de rattrapage (elle part normalement 15 minutes après la contresignature ; éteinte par défaut : `equipe.invitation_auto`).
    [
      "pages-equipe-invitations",
      async () => {
        const { passerInvitationsAutomatiques } = await import("./page-equipe-invitation");
        await passerInvitationsAutomatiques(maintenant);
      },
    ],
    // [B4] Rappels à J+5 et J+12 de l'invitation, puis plus rien (éteint par défaut : `equipe.rappels`).
    [
      "pages-equipe-rappels",
      async () => {
        const { passerRappelsInvitation } = await import("./page-equipe-invitation");
        await passerRappelsInvitation(maintenant);
      },
    ],
    // pt 10 : contrat signé par l'apporteur, pas contresigné depuis plus de 2 jours ouvrés.
    ["a-verifier-en-retard", async () => void (await alerterAVerifierEnRetard(maintenant))],
    // Annonce unique, éteinte par défaut ; aucune dépendance avec les autres étapes.
    // Lot 5-D3 : éteinte, ne lit rien. AVANT l'annonce, pour que l'ordre du plan soit tenu.
    ["publication-programmee", async () => void (await etapePublicationProgrammee(maintenant))],
    ["annonce-challenge", () => etapeAnnonceChallenge(maintenant)],
    // Carte de visite : le code `/c/<code>` est créé sans que l'apporteur n'ouvre rien (200 au plus par passage ;
    // éteint avec l'interrupteur de la carte ; une erreur par apporteur est capturée dans l'étape).
    [
      "codes-carte",
      async () => {
        const { passerCodesCarte } = await import("./etape-code-carte");
        await passerCodesCarte();
      },
    ],
    // « Présenté par » : reprise des rattachements en échec (éteint avec « Présenter un contact »).
    // AVANT « constat-primes ».
    [
      "presentations",
      async () => {
        const { passerPresentations } = await import("./etape-presentations");
        await passerPresentations();
      },
    ],
    // AVANT la confirmation par le silence : une présentation qui bascule aujourd'hui ne doit pas
    // être confirmée par le silence dans le même passage.
    ["bascule-regle-rendez-vous", () => etapeBasculeRegleRendezVous(maintenant, bilan)],
    // AVANT la confirmation par le silence : un rendez-vous réservé le jour de l'effet d'un avenant la fait attendre.
    [
      "reprise-rendez-vous-avenant",
      async () => void (await reprendreRendezVousDuJourDEffet(maintenant)),
    ],
    ["confirmation-tacite", () => etapeConfirmationTacite(maintenant, bilan)],
    ["terme", () => etapeTerme(maintenant, bilan)],
    // Lot 5-E2 : « Premiers pas » (éteint avec les niveaux). Aucun envoi à l'apporteur.
    ["accueil-premiers-pas", () => etapeAccueilPremiersPas(maintenant)],
    ["commissions", () => etapeCommissions(maintenant, bilan)],
    // Lot I : constat des primes, APRÈS les commissions (source unique des Journées).
    ["constat-primes", async () => void (await etapeConstatPrimes(maintenant))],
    // Lot 5-E2 : la prime de démarrage naît au niveau atteint, AVANT l'autofacturation.
    ["constat-franchissement", async () => void (await etapeConstatFranchissement(maintenant))],
    ["primes-sur-facture", () => etapeFactureRecue(maintenant)],
    // Les commissions devenues dues (ci-dessus) sont facturées dans la foulée, puis celles que la
    // vigilance libère (ci-dessous) le sont au passage horaire suivant.
    // Art. 4.5 (essai réel du 09/10) : une facture client annulée ou réduite par un avoir réduit,
    // annule, retient ou reprend la commission, AVANT que l'autofacturation ne la facture.
    ["avoirs-clients", async () => void (await reprendreApresAvoirsClients(maintenant))],
    // Suites d'un appel non retenu : rejouées AVANT l'autofacturation, pour toute ligne non retenue qui porte encore une
    // commission vivante (la clôture les applique déjà ; ceci rattrape une panne ou une ligne née entre-temps).
    [
      "appels-non-retenus",
      async () => {
        const { rejouerAppelsNonRetenus } = await import("./appel-non-retenu");
        await rejouerAppelsNonRetenus(maintenant);
      },
    ],
    ["autofacturation", () => etapeAutofacturation(maintenant, bilan)],
    ["vigilance", () => etapeVigilance(maintenant, bilan)],
    [
      "alerte-pieces-vigilance",
      async () =>
        void (bilan.alertesPiecesVigilance += await alerterPiecesVigilanceDeposees(maintenant)),
    ],
    ["commande-signee", () => etapeCommandeSignee(maintenant, bilan)],
    // Règle par rendez-vous : APRÈS « commande-signee » (une commande signée pendant la réservation
    // la valide avant que l'échéance ne puisse la clore).
    // Contrat 2.8, art. 3.2 : constate les rendez-vous annulés (AVANT les échéances, qui les lisent),
    // alerte en interne, et valide « annulé par Axion IA = tenu ». Aucun e-mail à l'apporteur.
    ["annulations-rendez-vous", () => etapeAnnulationsRendezVous(maintenant)],
    ["reservations-sans-rendez-vous", () => etapeReservationsSansRendezVous(maintenant, bilan)],
    ["reservations-echues", () => etapeReservationsEchues(maintenant, bilan)],
    // Art. 3.5 : la prise en charge Société (PR G), AVANT la file d'attente : une prise en charge
    // échue ce matin ouvre ses 30 jours de repos, et une protection terminée libère l'entreprise.
    [
      "prises-en-charge",
      () =>
        passerPrisesEnCharge(maintenant, bilan, prisma as never, (siren, terme) =>
          faitsDeLaSociete(siren, terme, null),
        ),
    ],
    // Art. 3.5 : la file d'attente (PR F), APRÈS les échéances : une réservation échue ce matin ouvre ses 30 jours de repos.
    ["file-attente", () => passerFileAttente(maintenant, bilan)],
    // « Après notre échange » (2026-12-08) : rappels J+3 / J+5 de l'e-mail envoyé à la main, SANS pièce
    // jointe. Importé à l'appel : le module décide et enfile, il ne charge rien au démarrage du passage.
    [
      "relances-apres-echange",
      async () => {
        const { passerRelancesApresEchange } =
          await import("@/features/commercial-application/relances-apres-echange");
        const r = await passerRelancesApresEchange(maintenant);
        bilan.rappelsApresEchange =
          (bilan.rappelsApresEchange ?? 0) + r.envoyees.j3 + r.envoyees.j5;
      },
    ],
    ["rappels-dossier", () => etapeRappelsDossier(maintenant, bilan)],
    // « À appeler » : une alerte interne par échéance (aucun e-mail à la personne).
    ["a-appeler", async () => void (await etapeAAppeler(maintenant))],
    // Rattrapage (07/10) : les pièces déposées avant le chiffrement au repos sont chiffrées.
    ["chiffrement-pieces", async () => void (await chiffrerPiecesEnClair())],
    // Art. 4.5 bis : un avoir de neutralisation resté sans PDF est régénéré et envoyé.
    ["avoirs-sans-piece", async () => void (await regenererAvoirsSansPiece(maintenant))],
    // Annexe 1, A1.7 : une commission « à qualifier » se règle sous soixante jours ; Williams
    // est alerté dix jours avant, puis le jour du dépassement.
    ["hors-grille", async () => void (await alerterHorsGrille(maintenant))],
    // Diligence INTERNE (non contractuelle) : une commission payée à 100 % depuis plus de
    // soixante jours dont la prestation n'est pas marquée réalisée. Aucun e-mail à l'apporteur.
    ["realisations-en-attente", async () => void (await alerterRealisationsEnAttente(maintenant))],
    // Rappel INTERNE (non contractuel) : une déclaration sans réponse depuis 15 jours.
    [
      "declarations-sans-reponse",
      async () => void (await alerterDeclarationsSansReponse(maintenant)),
    ],
    // Contrat 2.6 (art. 3.1, relecture de a1) : une commande à attribuer est relancée à J+10,
    // puis à J+15 (délai dépassé).
    ["commandes-a-attribuer", async () => void (await relancerAAttribuer(maintenant))],
    // Point 12 : le lundi, l'empreinte des contrats contresignés est revérifiée sur R2.
    ["integrite-contrats", async () => void (await verifierIntegriteContrats(maintenant))],
    // PR N : purge RGPD, le 1er du mois : neutralisée, l'étape ne fait rien (APPORTEURS_PURGE_RGPD sans effet).
    ["purge-rgpd", async () => void (await etapePurgeRgpd(maintenant))],
    // Point 20 : relecture du registre public pour les apporteurs sous contrat (alerte interne seule).
    ["controle-registre", async () => void (await controlerRegistreApporteurs(maintenant))],
    // Plan T2 PR3 : complète le registre des présentations anciennes (30 au plus par passage).
    ["registre-presentations", async () => void (await completerRegistresManquants(maintenant))],
    // Changement de compte bancaire : la demande restée sans confirmation plus de 24 h est annoncée à l'apporteur, une fois.
    ["demandes-compte-expirees", async () => void (await avertirDemandesExpirees(maintenant))],
    // Versement mensuel (réglage éteint : ne lit rien) : après l'autofacturation, la liste est à jour.
    ["versement-mensuel", async () => void (await passerAlertesVersement(maintenant))],
    // Suite d'accueil (lot 11-C2, éteint : ne lit ni n'écrit rien) : après les autres e-mails du matin,
    // pour voir ce que la personne a déjà reçu aujourd'hui.
    [
      "suite-accueil",
      async () => {
        if (suiteAccueilActive()) await etapeSuiteAccueil(maintenant);
      },
    ],
    [
      "frequence-emails",
      async () => {
        if (suiteAccueilActive()) await etapeFrequenceEmails(maintenant);
      },
    ],
    // Alertes de budget, EN DERNIER (après les constats et l'autofacturation). N'écrit que sa trace.
    ["enveloppes", () => etapeEnveloppes(maintenant)],
  ];
  for (const [nom, etape] of etapes) {
    if (seulement && !seulement.includes(nom)) continue;
    try {
      await etape();
    } catch (err) {
      bilan.erreurs += 1;
      console.error(`[reseau-apporteurs] étape « ${nom} » en échec :`, nomErreurNeutre(err));
      signalerErreurReseau(`passage quotidien : ${nom}`, err);
      // pt 5 : le job finit « vert » quoi qu'il arrive ; l'étape en erreur prévient donc
      // Williams, une fois par jour et par étape (jamais l'apporteur). Fail-soft.
      await alerteSurveillance({
        code: "apporteur_etape_en_erreur",
        cle: `etape-${nom}`,
        titre: `Réseau d'apporteurs : l'étape « ${nom} » du passage est en erreur`,
        message: `L'étape « ${nom} » a levé une erreur ; les autres étapes ont continué. Détail dans Sentry (service apporteur-crons). Elle sera rejouée au prochain passage.`,
        cibleId: nom,
        maintenant,
        niveau: "important",
      });
    }
  }
  return bilan;
}

/**
 * Le premier rattrapage qui suit le démarrage du worker est ATTENDU (pièces émises par l'ancien
 * worker pendant la fenêtre de mise en ligne) : il n'alerte pas ; les suivants, si.
 */
let premierPassageApresMiseEnLigne = true;

/** Le passage QUOTIDIEN : toutes les étapes. */
export async function passerReseauApporteurs(
  maintenant: Date = new Date(),
): Promise<BilanPassageReseau> {
  // Un changement de régime arrivé à échéance met la fiche à jour AVANT toute facturation du passage.
  // (La facturation lit `regimeApplicableAu` : elle ne dépend pas de cette bascule.)
  try {
    await basculerRegimesDuJour(maintenant);
  } catch (err) {
    signalerErreurReseau("passage quotidien : bascule du régime de TVA", err);
  }
  const bilan = await passer(maintenant, null);
  // Les commissions libérées par la vigilance ce matin sont facturées tout de suite, pas dans l'heure.
  if (bilan.liberees > 0) {
    try {
      await etapeAutofacturation(maintenant, bilan);
    } catch (err) {
      bilan.erreurs += 1;
      signalerErreurReseau("passage quotidien : autofacturation après libération", err);
    }
  }
  return bilan;
}

/**
 * Le passage HORAIRE (job `reseau-facturation`) : UNIQUEMENT « commissions » et « autofacturation ».
 * Une commission devient due dès que le client a payé à 100 % : l'apporteur est facturé dans l'heure.
 */
export async function passerFacturationApporteurs(
  maintenant: Date = new Date(),
): Promise<BilanPassageReseau> {
  const bilan = await passer(maintenant, ETAPES_FACTURATION);
  // Isolé : ne lève jamais et ne touche pas au bilan de la facturation (inerte si éteint).
  await rafraichirAuChangementDeJour(maintenant);
  return bilan;
}

async function etapeAutofacturation(maintenant: Date, bilan: BilanPassageReseau): Promise<void> {
  // Le régime de chaque pièce déjà émise est FIGÉ avant toute nouvelle émission : rattrapage des
  // pièces émises sans l'être (ancien worker pendant la fenêtre de mise en ligne). Jamais bloquant.
  try {
    const rattrapees = await figerPiecesManquantes();
    if (rattrapees > 0 && !premierPassageApresMiseEnLigne) {
      signalerErreurReseau(
        "pièces d'autofacture émises sans régime figé",
        new Error(`${rattrapees} pièce(s) figée(s) au rattrapage`),
      );
    }
    premierPassageApresMiseEnLigne = false;
  } catch (err) {
    signalerErreurReseau("passage : régime de TVA des pièces déjà émises", err);
  }
  const r = await facturerCommissionsDues(maintenant);
  bilan.autofacturesEmises += r.autofactures;
  bilan.commissionsFacturees += r.commissions;
  bilan.autofacturesEcartees += r.ecartees;
  bilan.erreurs += r.erreurs;
}

// (a) ─────────────────────────────────────────────────────────────────────

/** Un rendez-vous réservé attend une décision : le silence ne confirme pas, et l'équipe est prévenue chaque semaine. */
async function rendezVousADecider(id: string, maintenant: Date): Promise<boolean> {
  if (!(await lireRendezVousADecider([id])).has(id)) return false;
  await alerteInterne({
    jobId: `apporteur-rdv-a-decider-${id}-${Math.floor(maintenant.getTime() / (7 * 86_400_000))}`,
    code: "apporteur_rdv_a_decider",
    titre: "Rendez-vous réservé à valider ou à écarter",
    message:
      "Une entreprise en attente a réservé un rendez-vous. Validez-le ou écartez-le dans la console (Apporteurs › Entreprises présentées) : la confirmation habituelle attend votre décision.",
    cibleType: "PresentationEntreprise",
    cibleId: id,
    maintenant,
  });
  return true;
}

/** Relu APRÈS la confirmation par le silence : un rendez-vous proposé au même instant ne se perd pas sans alerte. */
async function signalerRendezVousAuMemeInstant(id: string, maintenant: Date): Promise<void> {
  if (!(await lireRendezVousADecider([id])).has(id)) return;
  await alerteInterne({
    jobId: `apporteur-rdv-tardif-${id}-silence`,
    code: "apporteur_rdv_tardif",
    titre: "Rendez-vous réservé avant la confirmation, reçu au même instant",
    message:
      "Un rendez-vous réservé pendant l'attente est arrivé au moment où l'entreprise était confirmée. La protection doit durer six mois à compter de cette réservation : la date affichée est trop courte. Signalez-le à l'équipe technique pour la faire corriger.",
    cibleType: "PresentationEntreprise",
    cibleId: id,
    maintenant,
  });
}

async function etapeConfirmationTacite(maintenant: Date, bilan: BilanPassageReseau): Promise<void> {
  const seuil = ajouterJours(maintenant, -CONFIRMATION_TACITE_JOURS);
  const seuilDeclaration = ajouterJours(
    maintenant,
    -(PRISE_DE_CONTACT_JOURS + CONFIRMATION_TACITE_JOURS),
  );
  // Contact envoyé il y a 30 jours OU déclaration reçue il y a 60 jours : un contact en retard
  // ne repousse pas l'échéance (art. 3.2 et 2.8 ; `dateConfirmationTaciteAvecContact`).
  const lignes = await prisma.presentationEntreprise.findMany({
    where: {
      statut: "reservee",
      contactEnvoyeAt: { not: null },
      OR: [{ contactEnvoyeAt: { lte: seuil } }, { recueAt: { lte: seuilDeclaration } }],
    },
    select: { id: true, contactEnvoyeAt: true, recueAt: true },
  });
  // ⚠️ Pas de « return » si la liste est vide : les déclarations JAMAIS contactées (plus bas)
  // doivent être examinées quand même.
  // Contrat art. 3.2 : le délai ne court pas tant que la prise de contact revient en erreur.
  const rebonds =
    lignes.length > 0
      ? await idsPriseDeContactRebondie(lignes.map((l) => l.id))
      : new Set<string>();
  // Règle par rendez-vous : une présentation qui porte une ligne de réservation n'est JAMAIS
  // confirmée par le silence, interrupteur éteint compris (la ligne fait foi, pas la variable).
  const reservees = await lireReservations(lignes.map((l) => l.id));
  for (const p of lignes) {
    if (rebonds.has(p.id)) continue;
    if (reservees.has(p.id)) continue;
    const confirmeeAt = dateConfirmationTaciteAvecContact(p.contactEnvoyeAt!, p.recueAt);
    if (confirmeeAt.getTime() > maintenant.getTime()) continue;
    // Garde RELUE juste avant l'écriture : une réservation née depuis la lecture l'emporte.
    if ((await lireReservations([p.id])).has(p.id)) continue;
    if (await rendezVousADecider(p.id, maintenant)) continue;
    const r = await prisma.presentationEntreprise.updateMany({
      where: { id: p.id, statut: "reservee" },
      data: {
        statut: "confirmee",
        confirmationTacite: true,
        confirmeeAt,
        // Contrat 2.2 (art. 3.4) : six mois depuis la déclaration, pas depuis la confirmation.
        protegeeJusquAt: finDeProtection(p.recueAt),
      },
    });
    bilan.confirmeesTacites += r.count;
    if (r.count === 1) await signalerRendezVousAuMemeInstant(p.id, maintenant);
    if (r.count === 1) await annoncerAttribution(p.id, "confirmee");
  }

  // Art. 3.2 : la Société prend contact dans les 30 jours de la déclaration ; À DÉFAUT, le délai
  // de confirmation court à compter de l'expiration de ce délai. Une déclaration JAMAIS contactée
  // est donc réputée confirmée 30 + 30 jours après sa réception (relecture de a1, 08/10 : elle
  // restait « à l'étude » sans fin). Aucun message n'étant parti, aucun rebond à attendre.
  const sansContact = await prisma.presentationEntreprise.findMany({
    where: {
      statut: "reservee",
      contactEnvoyeAt: null,
      recueAt: {
        lte: ajouterJours(maintenant, -(PRISE_DE_CONTACT_JOURS + CONFIRMATION_TACITE_JOURS)),
      },
    },
    select: { id: true, recueAt: true },
  });
  const reservees2 = await lireReservations(sansContact.map((l) => l.id));
  for (const p of sansContact) {
    if (reservees2.has(p.id)) continue;
    if ((await lireReservations([p.id])).has(p.id)) continue;
    if (await rendezVousADecider(p.id, maintenant)) continue;
    const r = await prisma.presentationEntreprise.updateMany({
      where: { id: p.id, statut: "reservee", contactEnvoyeAt: null },
      data: {
        statut: "confirmee",
        confirmationTacite: true,
        confirmeeAt: dateConfirmationTaciteSansContact(p.recueAt),
        protegeeJusquAt: finDeProtection(p.recueAt),
      },
    });
    bilan.confirmeesTacites += r.count;
    if (r.count === 1) await signalerRendezVousAuMemeInstant(p.id, maintenant);
    if (r.count === 1) await annoncerAttribution(p.id, "confirmee");
  }
}

// (g bis) ─────────────────────────────────────────────────────────────

/**
 * Décision de Will (26/11/2026) : les présentations EN ATTENTE faites sous l'ancienne règle (silence)
 * passent à la règle du 1er rendez-vous tenu ou du devis signé. Une ligne de réservation est ajoutée
 * (terme = `termeApresBascule` : au moins 30 jours après la bascule) ; rien n'est modifié ni supprimé sur la présentation, et
 * une attribution déjà définitive (`confirmee`) n'est jamais lue. Interrupteur éteint : rien.
 */
async function etapeBasculeRegleRendezVous(
  maintenant: Date,
  bilan: BilanPassageReseau,
): Promise<void> {
  if (!validationParRendezVousActive()) return;
  const basculees: Array<{ id: string; denomination: string; terme: Date }> = [];
  try {
    await basculerParPages(maintenant, bilan, basculees);
  } finally {
    await signalerBascules(basculees, maintenant);
  }
}

/**
 * Une seule alerte interne par passage qui a basculé quelque chose : le rapprochement des rendez-vous
 * ne se déclenche qu'à l'apparition d'un rendez-vous, donc un rendez-vous DÉJÀ pris ou tenu avant la
 * bascule n'est jamais proposé tout seul : à vérifier à la main. Signale aussi les termes courts.
 */
async function signalerBascules(
  basculees: ReadonlyArray<{ id: string; denomination: string; terme: Date }>,
  maintenant: Date,
): Promise<void> {
  if (basculees.length === 0) return;
  // Jour à l'heure de Paris ; la clé dépend AUSSI du contenu (hachage des ids basculés) : un second
  // passage le même jour, qui bascule d'autres présentations, n'est pas avalé par la dédup.
  const jour = maintenant.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const empreinte = createHash("sha256")
    .update(
      basculees
        .map((b) => b.id)
        .sort()
        .join(","),
    )
    .digest("hex")
    .slice(0, 12);
  const liste = basculees
    .slice(0, 50)
    .map((b) => {
      const reste = Math.max(0, Math.ceil((b.terme.getTime() - maintenant.getTime()) / 86_400_000));
      return `${b.denomination} (jusqu'au ${dateEnClair(b.terme)}${reste <= 15 ? `, ${reste} j restants` : ""})`;
    })
    .join(" ; ");
  const reste =
    basculees.length > 50
      ? ` ; … et ${basculees.length - 50} autres (voir le journal apporteur.presentation_basculee_rendez_vous)`
      : "";
  await alerteInterne({
    jobId: `apporteur-bascule-lot-${jour}-${empreinte}`,
    code: "apporteur_bascule_rendez_vous",
    titre: `${basculees.length} présentation(s) passée(s) à la règle du rendez-vous`,
    message: `Ces présentations en attente ne sont plus confirmées par le silence : ${liste}${reste}. Vérifiez les rendez-vous déjà pris ou tenus avec ces entreprises depuis la saisie : ils ne sont pas proposés automatiquement. À valider dans la console (Apporteurs › Entreprises présentées).`,
    cibleType: "PresentationEntreprise",
    cibleId: "bascule",
    maintenant,
  });
}

async function basculerParPages(
  maintenant: Date,
  bilan: BilanPassageReseau,
  basculees: Array<{ id: string; denomination: string; terme: Date }>,
): Promise<void> {
  let curseur: { at: Date; id: string } | null = null;
  for (let page = 0; page < PAGES_ECHEANCES_MAX; page++) {
    const lignes: Array<{
      id: string;
      denomination: string;
      recueAt: Date;
      contactEnvoyeAt: Date | null;
      apporteurId: string;
      apporteur: { statut: string; signatureApporteur: unknown };
    }> = await prisma.presentationEntreprise.findMany({
      where: {
        statut: "reservee",
        ...(curseur
          ? {
              OR: [
                { recueAt: { gt: curseur.at } },
                { recueAt: curseur.at, id: { gt: curseur.id } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        denomination: true,
        recueAt: true,
        contactEnvoyeAt: true,
        apporteurId: true,
        apporteur: { select: { statut: true, signatureApporteur: true } },
      },
      orderBy: [{ recueAt: "asc" }, { id: "asc" }],
      take: PAGE_ECHEANCES,
    });
    if (lignes.length === 0) return;
    let reservees: Awaited<ReturnType<typeof lireReservations>>;
    try {
      reservees = await lireReservations(lignes.map((l) => l.id));
    } catch (err) {
      if (tableAbsente(err)) return;
      throw err;
    }
    const avenants = await lireAvenantsEnregistres(lignes.map((l) => l.apporteurId));
    const sansLigne = lignes.filter((l) => !reservees.has(l.id));
    const rebonds =
      sansLigne.length > 0
        ? await idsPriseDeContactRebondie(sansLigne.map((l) => l.id))
        : new Set<string>();
    for (const p of sansLigne) {
      // L'avenant n° 3 (garantie) ne change ni la date ni la clause de la bascule.
      const avenant = sansAvenantGarantie(avenants.get(p.apporteurId));
      // Avenant enregistré : la bascule est datée de sa date d'effet (art. 13.5), pas du passage.
      const reference = dateEffetAvenant(avenant) ?? maintenant;
      const d = basculeVersRendezVous({
        statut: "reservee",
        recueAt: p.recueAt,
        apporteur: {
          statut: p.apporteur.statut,
          signature: p.apporteur.signatureApporteur,
          avenant,
        },
        // Même date que l'étape (a), lue à la date de référence : atteinte, la présentation est déjà acquise.
        silenceAtteint:
          (p.contactEnvoyeAt
            ? dateConfirmationTaciteAvecContact(p.contactEnvoyeAt, p.recueAt)
            : dateConfirmationTaciteSansContact(p.recueAt)
          ).getTime() <= reference.getTime(),
        aUneLigne: false,
        rebond: rebonds.has(p.id),
        actif: validationParRendezVousActive(),
        maintenant: reference,
      });
      if (d.bascule) {
        // Terme calculé à la date d'effet de l'avenant (art. 13.5). Si le passage survient
        // longtemps après, max(saisie + 60 j, effet + 30 j) est déjà passé : on ne date jamais
        // une réservation dans le passé, elle court alors jusqu'à la fin (heure de Paris) du 30e jour suivant, comme termeApresBascule.
        const terme =
          d.reserveeJusquAt.getTime() < maintenant.getTime()
            ? finDuNiemeJourParis(maintenant, DELAI_MINIMAL_BASCULE_JOURS + 1)
            : d.reserveeJusquAt;
        try {
          const ok = await prisma.$transaction(async (tx) => {
            // Garde RELUE dans la transaction : une confirmation ou une ligne née depuis la lecture l'emporte.
            const cur = await tx.presentationEntreprise.findUnique({
              where: { id: p.id },
              select: { statut: true },
            });
            if (cur?.statut !== "reservee") return false;
            if (await tx.presentationReservation.findUnique({ where: { presentationId: p.id } }))
              return false;
            await enregistrerReservation(p.id, terme, tx);
            await tx.activityLog.create({
              data: {
                action: "apporteur.presentation_basculee_rendez_vous",
                targetType: "presentation_entreprise",
                targetId: p.id,
                changes: {
                  reserveeJusquAt: terme.toISOString(),
                  // Date d'effet qui a servi à décider la bascule (art. 13.5) : utile en cas de litige.
                  dateEffet: reference.toISOString(),
                } as object,
              },
            });
            return true;
          });
          if (ok) {
            bilan.basculees += 1;
            basculees.push({ id: p.id, denomination: p.denomination, terme });
          }
        } catch (err) {
          // Table absente (migration pas encore passée) : on s'arrête, sans erreur.
          if (tableAbsente(err)) return;
          // Clé primaire déjà prise : une autre ligne est née entre-temps, rien à faire.
          if ((err as { code?: unknown })?.code === "P2002") continue;
          // Toute autre erreur : comptée au bilan, la boucle continue (une ligne en échec ne bloque pas les suivantes).
          bilan.erreurs += 1;
          signalerErreurReseau("bascule vers la règle du rendez-vous", err);
        }
      } else if (d.motif === "rebond" || d.motif === "terme_depasse") {
        // Terme dépassé sans rebond : le silence confirme au plus tard le lendemain, rien à signaler.
        bilan.basculeesEcartees += 1;
        if (d.motif === "rebond")
          await alerteInterne({
            jobId: `apporteur-bascule-ecartee-rebond-${p.id}`,
            code: "apporteur_bascule_ecartee",
            titre: `Présentation non basculée vers la règle du rendez-vous : ${p.denomination}`,
            message: `La prise de contact de ${p.denomination} est revenue en erreur : l'ancienne règle est suspendue et la présentation n'a pas été basculée vers la règle du rendez-vous. À trancher dans la console (Apporteurs › Entreprises présentées).`,
            cibleType: "PresentationEntreprise",
            cibleId: p.id,
            maintenant,
          });
      }
    }
    if (lignes.length < PAGE_ECHEANCES) return;
    const der = lignes[lignes.length - 1]!;
    curseur = { at: der.recueAt, id: der.id };
  }
}

// (b) ─────────────────────────────────────────────────────────────────────

const STATUTS_DEVIS_EN_COURS = ["envoye"] as const;
const STATUTS_FINANCEMENT_OUVERT = ["a_monter", "envoye", "accord_recu"] as const;

/**
 * Les faits de la Société qui justifient une prolongation, lus dans SES données :
 * devis en cours, dernier rendez-vous ou échange, dossier de financement ouvert.
 */
export async function faitsDeLaSociete(
  siren: string,
  terme: Date,
  emailPersonne: string | null,
): Promise<{ devisEnCours: boolean; dernierEchangeAt: Date | null; financementEnCours: boolean }> {
  const clients = await prisma.client.findMany({ where: { siren }, select: { id: true } });
  const clientId = { in: clients.map((c) => c.id) };
  const depuis = ajouterJours(terme, -PROLONGATION_FAITS_RECENTS_JOURS);
  const [devis, rencontres, calendly, financements] = await Promise.all([
    clients.length
      ? prisma.devis.count({
          where: {
            clientId,
            statut: { in: [...STATUTS_DEVIS_EN_COURS] },
            acceptedAt: null,
            declinedAt: null,
            dateValidite: { gte: terme },
          },
        })
      : Promise.resolve(0),
    clients.length
      ? prisma.rencontre.findMany({
          where: {
            clientId,
            OR: [{ statut: null }, { statut: { in: ["tenu", "planifie"] } }],
            AND: [
              {
                OR: [
                  { debutReel: { gte: depuis, lte: terme } },
                  { debutReel: null, debutPrevu: { gte: depuis, lte: terme } },
                ],
              },
            ],
          },
          select: { debutReel: true, debutPrevu: true },
          take: 20,
        })
      : Promise.resolve([] as Array<{ debutReel: Date | null; debutPrevu: Date | null }>),
    emailPersonne
      ? prisma.calendlyEvent.findMany({
          where: {
            inviteeEmail: emailPersonne,
            status: { in: ["scheduled", "completed"] },
            startTime: { gte: depuis, lte: terme },
          },
          select: { startTime: true },
          take: 20,
        })
      : Promise.resolve([] as Array<{ startTime: Date | null }>),
    clients.length
      ? prisma.dossierFinancement.count({
          where: { clientId, statut: { in: [...STATUTS_FINANCEMENT_OUVERT] } },
        })
      : Promise.resolve(0),
  ]);
  const dates = [
    ...rencontres.map((r) => r.debutReel ?? r.debutPrevu),
    ...calendly.map((c) => c.startTime),
  ].filter((d): d is Date => d instanceof Date);
  const dernier = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;
  return {
    devisEnCours: devis > 0,
    dernierEchangeAt: dernier,
    financementEnCours: financements > 0,
  };
}

async function etapeTerme(maintenant: Date, bilan: BilanPassageReseau): Promise<void> {
  const echues = await prisma.presentationEntreprise.findMany({
    where: { statut: "confirmee", protegeeJusquAt: { lte: maintenant } },
    select: {
      id: true,
      siren: true,
      protegeeJusquAt: true,
      prolongeeAt: true,
      personneEmail: true,
    },
  });
  for (const p of echues) {
    const terme = p.protegeeJusquAt!;
    const deja = p.prolongeeAt !== null;
    const faits = deja
      ? { devisEnCours: false, dernierEchangeAt: null, financementEnCours: false }
      : await faitsDeLaSociete(p.siren, terme, decryptPii(p.personneEmail) ?? null);
    const motif = motifDeProlongation({ deja, ...faits, terme });
    if (motif) {
      const r = await prisma.presentationEntreprise.updateMany({
        where: { id: p.id, statut: "confirmee", prolongeeAt: null },
        data: {
          protegeeJusquAt: ajouterMois(terme, PROLONGATION_MOIS),
          prolongeeAt: maintenant,
          motifProlongation: motif,
        },
      });
      bilan.prolongees += r.count;
      if (r.count === 1) await annoncerAttribution(p.id, "prolongee");
    } else {
      const r = await prisma.presentationEntreprise.updateMany({
        where: { id: p.id, statut: "confirmee", protegeeJusquAt: terme },
        data: { statut: "terminee" },
      });
      bilan.terminees += r.count;
    }
  }
}

// (c) ─────────────────────────────────────────────────────────────────────

/**
 * Alertes internes sur les commandes encore à attribuer : une seule par seuil (10 jours, puis 15 jours après
 * l'ouverture de la ligne), envoyée au premier passage qui trouve le seuil atteint. Elle ne décide rien et
 * n'écrit rien sur la commande ; le texte donne le nombre réel de jours écoulés.
 */
async function relancerAAttribuer(maintenant: Date): Promise<void> {
  const enAttente = await lireAAttribuerEnAttente();
  // Date du solde et SIREN de la fiche client de chaque commande : une ligne ouverte par la règle de la
  // date fixe compte ses relances depuis son ouverture, pas depuis l'encaissement. Le motif n'est pas
  // stocké sur la ligne : on le recalcule (client sans SIREN ET commande soldée avant la date fixe) ;
  // toute autre ligne garde le libellé du contrat.
  const paiements = new Map(
    enAttente.some((c) => relanceAttributionDue(c.creeAt, maintenant))
      ? (
          await prisma.factureFormation.findMany({
            where: { id: { in: enAttente.map((c) => c.factureId) } },
            select: { id: true, paidAt: true, client: { select: { siren: true } } },
          })
        ).map((f) => [f.id, { paidAt: f.paidAt, clientSansSiren: !f.client?.siren }] as const)
      : [],
  );
  for (const c of enAttente) {
    const due = relanceAttributionDue(c.creeAt, maintenant);
    if (!due) continue;
    const lue = paiements.get(c.factureId);
    const paye = lue?.paidAt;
    const ouverteParDateFixe =
      (lue?.clientSansSiren ?? false) &&
      (!paye || paye.getTime() < SIREN_PAR_SIRET_COMMISSIONNE_DEPUIS.getTime());
    const precision = ouverteParDateFixe
      ? `(ligne ouverte car la commande a été soldée avant le ${JOUR_SIREN_PAR_SIRET})`
      : "(contrat 2.6, art. 3.1 : 15 jours de l'encaissement)";
    const joursEcoules = Math.floor((maintenant.getTime() - c.creeAt.getTime()) / 86_400_000);
    const jobId = `apporteur-commande-a-attribuer-${c.factureId}-j${due}`;
    if (await dejaEnvoye(jobId)) continue;
    await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: due === 15 ? "critique" : "important",
        code: "apporteur_commande_a_attribuer_relance",
        titre:
          due === 15
            ? "Commande à attribuer : 15 jours atteints"
            : "Commande à attribuer : 10 jours atteints",
        message: `Une commande payée de l'entreprise SIREN ${c.siren} attend votre choix d'attribution depuis ${joursEcoules} jours ${precision}. Console › Apporteurs › Commissions › Commandes à attribuer.`,
        cibleType: "FactureFormation",
        cibleId: c.factureId,
        createdAt: maintenant.toLocaleDateString("fr-FR"),
      },
      { jobId, entityType: "FactureFormation", entityId: c.factureId },
    );
  }
}

/**
 * Contrat 2.6 (relecture de a1) : une commande soldée dont l'établissement ne correspond à aucune
 * attribution exacte (SIRET absent, autre établissement, siège qui paie pour l'agence) passe « À
 * ATTRIBUER » : Williams est alerté UNE fois et choisit dans la console (art. 3.1 : sous 15 jours
 * de l'encaissement ; la commission reste due et le délai de paiement court de l'attribution).
 */
/** Pourquoi une commande qu'une présentation couvre passe quand même « à attribuer ». */
type MotifAAttribuer =
  "devis" | "devis-illisible" | "societe" | "siren-par-siret" | "siret-devis-invalide";

const OU_CHOISIR = "dans la console (Apporteurs › Commissions › Commandes à attribuer)";
const FIN_ALERTE_A_ATTRIBUER = `${OU_CHOISIR} dans les 15 jours de l'encaissement (contrat 2.6, art. 3.1)`;
const JOUR_SIREN_PAR_SIRET = "19/12/2026";

function messageAAttribuer(siren: string, motif?: MotifAAttribuer): string {
  // Commande ancienne, lue pour la première fois : aucun délai compté de l'encaissement (déjà passé).
  if (motif === "siren-par-siret")
    return `Une commande payée de l'entreprise SIREN ${siren} n'a pas été attribuée automatiquement : le client n'a pas de SIREN sur sa fiche (SIREN tiré du SIRET du devis ou de la fiche) et la commande a été soldée avant le ${JOUR_SIREN_PAR_SIRET}. Aucune commission n'a été créée. Choisissez l'apporteur, ou « aucun », ${OU_CHOISIR}.`;
  if (motif === "siret-devis-invalide")
    return `Une commande payée de l'entreprise SIREN ${siren} n'a pas été attribuée automatiquement : le SIRET porté par son devis est invalide (clé de contrôle fausse) ; il n'est pas remplacé par un autre SIRET sans votre accord. Aucune commission n'a été créée. Corrigez le devis, ou choisissez l'apporteur, ou « aucun », ${FIN_ALERTE_A_ATTRIBUER}.`;
  if (motif === "devis-illisible")
    return `Une commande payée de l'entreprise SIREN ${siren} n'a pas été attribuée automatiquement : la date d'émission de son devis est illisible (chaîne des devis remplacés incomplète ou trop longue), le contrôle « devis antérieur à la déclaration » ne peut pas être fait. Aucune commission n'a été créée. Choisissez l'apporteur, ou « aucun », ${FIN_ALERTE_A_ATTRIBUER}.`;
  if (motif === "devis")
    return `Une commande payée de l'entreprise SIREN ${siren} n'a pas été attribuée automatiquement : son devis a été émis avant la déclaration de l'apporteur (même contrôle qu'à la signature). Aucune commission n'a été créée. Choisissez l'apporteur, ou « aucun », ${FIN_ALERTE_A_ATTRIBUER}.`;
  if (motif === "societe")
    return `Une commande payée de l'entreprise SIREN ${siren} n'a pas été attribuée automatiquement : l'entreprise était déjà suivie par la Société à la date de la déclaration de l'apporteur (art. 3.5, même contrôle qu'à la signature). Aucune commission n'a été créée. Choisissez l'apporteur, ou « aucun », ${FIN_ALERTE_A_ATTRIBUER}.`;
  return `Une commande payée de l'entreprise SIREN ${siren} ne correspond exactement à aucun établissement attribué (SIRET absent, autre établissement, ou siège qui paie pour une agence). Choisissez l'apporteur, ou « aucun », ${FIN_ALERTE_A_ATTRIBUER}.`;
}

async function alerterAAttribuer(
  factureId: string,
  siren: string,
  maintenant: Date,
  motif?: MotifAAttribuer,
) {
  const jobId = `apporteur-commande-a-attribuer-${factureId}`;
  try {
    if (await dejaEnvoye(jobId)) return;
    await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: "important",
        code: "apporteur_commande_a_attribuer",
        titre: "Commande payée à attribuer à un apporteur (sous 15 jours)",
        message: messageAAttribuer(siren, motif),
        cibleType: "FactureFormation",
        cibleId: factureId,
        createdAt: maintenant.toLocaleDateString("fr-FR"),
      },
      { jobId, entityType: "FactureFormation", entityId: factureId },
    );
  } catch (err) {
    signalerErreurReseau("alerte commande à attribuer", err);
  }
}

/**
 * Commandes soldées sans SIREN sur la fiche client ni SIRET valide (devis, sinon fiche) : aucune
 * commission ne peut être calculée. Une alerte (une par commande) SEULEMENT si une déclaration
 * d'apporteur, reçue au plus tard à la date de la commande, porte la même adresse de contact que le
 * client (empreinte de recherche) ; sans lien, la vente est une vente ordinaire et n'alerte personne.
 * `dejaEnvoye` est lu AVANT toute autre lecture, puis les empreintes de toutes les commandes restantes
 * en UNE requête. Aucun nom ni adresse dans l'alerte. Panne de lecture : rien n'est conclu, le
 * passage suivant recommence.
 */
async function alerterSansSiren(
  commandes: ReadonlyArray<{ factureId: string; contactEmail: string | null; signeeAt: Date }>,
  maintenant: Date,
): Promise<void> {
  if (commandes.length === 0) return;
  try {
    const aFaire: Array<{ factureId: string; hash: string; signeeAt: Date; jobId: string }> = [];
    for (const c of commandes) {
      const jobId = `apporteur-commande-sans-siren-${c.factureId}`;
      if (await dejaEnvoye(jobId)) continue;
      const hash = hashEmailForLookup(c.contactEmail);
      if (hash) aFaire.push({ factureId: c.factureId, hash, signeeAt: c.signeeAt, jobId });
    }
    if (aFaire.length === 0) return;
    const liens = await prisma.presentationEntreprise.findMany({
      where: {
        personneEmailHash: { in: [...new Set(aFaire.map((c) => c.hash))] },
        statut: { in: ["reservee", "confirmee", "terminee"] },
      },
      select: { personneEmailHash: true, recueAt: true },
    });
    for (const c of aFaire) {
      const lie = liens.some(
        (l) => l.personneEmailHash === c.hash && l.recueAt.getTime() <= c.signeeAt.getTime(),
      );
      if (!lie) continue;
      await alerteInterne({
        jobId: c.jobId,
        code: "apporteur_commande_sans_siren",
        titre: "Commande payée sans SIREN ni SIRET : commission impossible à calculer",
        message:
          "Une commande payée n'a ni SIREN sur la fiche client ni SIRET valide (devis ou fiche client), et une déclaration d'apporteur existe pour la même personne de contact. Aucune commission n'a été créée. Renseignez le SIREN du client ou le SIRET du devis : le passage suivant reprendra la commande.",
        cibleType: "FactureFormation",
        cibleId: c.factureId,
        maintenant,
      });
    }
  } catch (err) {
    signalerErreurReseau("alerte commande sans SIREN", err);
  }
}

/**
 * SIREN net : la même normalisation que la console (`sirenNormalise`, 9 premiers chiffres d'un SIREN ou d'un
 * SIRET), puis la clé de Luhn ; sinon `null` : une valeur vide ou invalide ne vaut rien.
 */
function sirenNet(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const n = sirenNormalise(v);
  return n !== "" && sirenValide(n) ? n : null;
}

/**
 * Le SIREN de l'apporteur est-il celui de l'entreprise qui commande ? Deux valeurs vides ou invalides ne sont
 * jamais égales. Même SIREN, autre établissement : c'est la même entreprise.
 */
export function memeEntrepriseQueLApporteur(
  sirenApporteur: unknown,
  ...entreprises: unknown[]
): boolean {
  const a = sirenNet(sirenApporteur);
  return a !== null && entreprises.some((e) => sirenNet(e) === a);
}

type DbApporteurs = Pick<typeof prisma, "apporteurReseau">;

/** SIREN de l'apporteur, LU EN BASE à chaque appel (jamais celui d'une lecture plus ancienne). */
async function lireSirenApporteur(db: DbApporteurs, apporteurId: string): Promise<string | null> {
  const a = await db.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { siren: true },
  });
  return a?.siren ?? null;
}

/** Une alerte interne par commande (clé stable), texte simple : ni nom ni coordonnée. */
async function alerterPropreEntreprise(factureId: string, maintenant: Date) {
  await alerteInterne({
    jobId: `apporteur-commande-propre-entreprise-${factureId}`,
    code: "apporteur_commande_propre_entreprise",
    titre: "Commande de l'entreprise de l'apporteur : aucune commission",
    message:
      "Une commande payée vient de l'entreprise de l'apporteur qui l'avait présentée (même SIREN). Aucune commission ni part de parrain n'a été créée. Vérifiez le SIREN de l'apporteur et celui du client si vous pensez à une erreur.",
    cibleType: "FactureFormation",
    cibleId: factureId,
    maintenant,
  });
}

/** Une seule alerte par jour : des commissions attendent parce que l'état de l'examen n'a pas pu être lu. Aucune donnée de personne. */
async function alerterLectureExamen(nombre: number, maintenant: Date) {
  await alerteInterne({
    jobId: `apporteur-commissions-examen-illisible-${maintenant.toISOString().slice(0, 10)}`,
    code: "apporteur_commissions_examen_illisible",
    titre: "Commissions en attente : l'état de l'examen des appels n'a pas pu être lu",
    message: `${nombre} présentation(s) née(s) d'un appel attendent : l'état de l'examen est illisible, aucune commission n'a été créée ni versée pour elles. Les autres commissions ont suivi leur cours. Le prochain passage réessaie.`,
    cibleType: "PresentationEntreprise",
    cibleId: "examen",
    maintenant,
  });
}

async function alerterDeuxApporteurs(factureId: string, siren: string, maintenant: Date) {
  await alerteInterne({
    jobId: `apporteur-commande-deux-apporteurs-${factureId}`,
    code: "apporteur_commande_deux_apporteurs",
    titre: "Commande déjà commissionnée à un autre apporteur : aucune seconde commission",
    message: `Une commande payée de l'entreprise SIREN ${siren} est couverte par deux apporteurs, et l'un d'eux est déjà commissionné pour cette commande. Aucune seconde commission n'a été créée. À trancher dans la console (Apporteurs › Entreprises présentées).`,
    cibleType: "FactureFormation",
    cibleId: factureId,
    niveau: "critique",
    maintenant,
  });
}

const SELECT_PRESENTATION_PROTEGEE = {
  id: true,
  apporteurId: true,
  siren: true,
  denomination: true,
  recueAt: true,
  statut: true,
  confirmeeAt: true,
  protegeeJusquAt: true,
  apporteur: {
    select: {
      prenom: true,
      nom: true,
      email: true,
      parrainId: true,
      signeParSocieteAt: true,
      // La version signée décide de la grille (décision du 27/11).
      signatureApporteur: true,
    },
  },
} as const;

/**
 * Présentations qui ont été protégées : confirmées, ou terminées après une protection.
 *
 * Règle par rendez-vous : s'y ajoutent les présentations `reservee` ou `terminee` qui portent une
 * ligne de RÉSERVATION non validée (réservation en cours, échue ou ramenée par une résiliation).
 * `dementie`, `deja_connue` et `hors_champ` n'y entrent jamais, ligne ou non : un manquement ou une
 * entreprise déjà connue ne rapporte rien. Une présentation validée (ligne `valideeAt`) est
 * `confirmee` : elle passe par la première requête, jugée sur sa seule protection.
 */
export async function lirePresentationsProtegees(): Promise<
  Array<PresentationProtegee & ProtegeeLue>
> {
  const protegees = await prisma.presentationEntreprise.findMany({
    where: {
      statut: { in: ["confirmee", "terminee"] },
      confirmeeAt: { not: null },
      protegeeJusquAt: { not: null },
    },
    select: SELECT_PRESENTATION_PROTEGEE,
  });
  const reservations = await lireReservationsNonValidees();
  const reservees =
    reservations.size === 0
      ? []
      : await prisma.presentationEntreprise.findMany({
          where: {
            id: { in: [...reservations.keys()] },
            statut: { in: ["reservee", "terminee"] },
            confirmeeAt: null,
          },
          select: SELECT_PRESENTATION_PROTEGEE,
        });
  // `appel_v4` : la réception de la demande d'où chaque présentation est née par un contact déclaré à temps (source
  // unique de la commande signée, du paiement et de l'avoir). Table absente : aucune (`lireReceptionsAppel`).
  const receptions = await lireReceptionsAppel([...protegees, ...reservees].map((p) => p.id));
  const avecReception = <T extends { id: string }>(p: T) => {
    const r = receptions.get(p.id);
    return r ? { ...p, receptionDemandeAppel: r } : p;
  };
  return [
    ...protegees.map((p) => avecReception({ ...p, reservation: null })),
    ...reservees.map((p) =>
      avecReception({
        ...p,
        // `statut: "reservee"` pour `commandeCouverte`, que la présentation soit encore réservée,
        // échue ou résiliée : c'est la FIN de la réservation (ramenée par la résiliation) qui borne.
        reservation: {
          reserveeJusquAt: reservations.get(p.id)!.reserveeJusquAt,
          echueAt: reservations.get(p.id)!.echueAt,
          statut: "reservee",
        },
      }),
    ),
  ];
}

type ProtegeeLue = {
  apporteur: {
    prenom: string;
    nom: string;
    email: string;
    parrainId: string | null;
    signeParSocieteAt: Date | null;
    /** Lue seulement pour poser `versionContrat` à la création (relevé mensuel, lot R). */
    signatureApporteur?: unknown;
  };
};

/** Les fins de réservation des lignes NON validées (table absente : aucune). */
async function lireReservationsNonValidees(): Promise<
  Map<string, { reserveeJusquAt: Date; echueAt: Date | null }>
> {
  const m = new Map<string, { reserveeJusquAt: Date; echueAt: Date | null }>();
  try {
    const ls = await prisma.presentationReservation.findMany({
      where: { valideeAt: null },
      select: { presentationId: true, reserveeJusquAt: true, echueAt: true },
    });
    for (const l of ls)
      m.set(l.presentationId, { reserveeJusquAt: l.reserveeJusquAt, echueAt: l.echueAt ?? null });
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  return m;
}

function parSiren<T extends { siren: string }>(l: readonly T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of l) m.set(x.siren, [...(m.get(x.siren) ?? []), x]);
  return m;
}

function estDoublon(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";
}

async function etapeCommissions(maintenant: Date, bilan: BilanPassageReseau): Promise<void> {
  const presentations = await lirePresentationsProtegees();
  if (presentations.length === 0) return;
  // Les tables de l'examen sont-elles en base ? Sondé UNE fois, hors transaction (une erreur SQL annulerait la
  // transaction d'écriture). Une panne autre qu'une absence arrête l'étape : rien ne naît sur une lecture impossible.
  // Une panne de lecture n'arrête PLUS toute l'étape : seules les présentations nées d'un appel (les seules dont un examen
  // peut retenir la commission) attendent, rien n'est créé pour elles, une alerte part ; les autres suivent leur cours.
  let examenOk = false;
  let examenEnPanne = false;
  try {
    examenOk = await examenDisponible();
  } catch (err) {
    examenEnPanne = true;
    signalerErreurReseau("sonde de l'examen (commissions)", err);
  }
  const enAttenteExamen = new Set<string>();
  const index = parSiren(presentations);
  // Une commande signée avant la plus ancienne déclaration ne peut être couverte par aucune.
  // `appel_v4` : la borne descend à la réception de la demande d'où une présentation est née (`debutDeLIntervalle`).
  const plusAncienneRecue = new Date(
    Math.min(...presentations.map((p) => debutDeLIntervalle(p.recueAt, p.receptionDemandeAppel))),
  );
  // Avenant 2.8 ENREGISTRÉ de chaque apporteur : sa date d'effet bascule la grille (art. 13.5).
  const avenants = await lireAvenantsEnregistres([
    ...new Set(presentations.map((p) => p.apporteurId)),
  ]);
  const etablissements = await lireEtablissements(presentations.map((p) => p.id));
  const payees = await prisma.factureFormation.findMany({
    where: {
      // QNC L02 — une facture d'ESSAI ne fonde aucune commission d'apporteur.
      ...FACTURE_HORS_ESSAI,
      statut: "payee",
      avoirDeId: null,
      // Règle du 25/11 : rien sur les abonnements ni la maintenance (factures de plan récurrent).
      planRecurrentId: null,
      // Un client sans SIREN n'est plus écarté en silence : le SIREN peut venir du SIRET du devis
      // (lu plus bas), et sans aucun des deux une alerte est possible si un lien apporteur existe.
      AND: [
        {
          OR: [
            { client: { siren: { in: [...index.keys()] } } },
            {
              client: { OR: [{ siren: null }, { siren: "" }] },
              emiseAt: { gte: plusAncienneRecue },
            },
          ],
        },
      ],
    },
    select: { id: true, devisId: true },
  });
  if (payees.length === 0) return;
  // La commande entière : toutes les factures du même devis (acompte + solde), et les avoirs.
  const devisIds = [...new Set(payees.map((f) => f.devisId).filter((d): d is string => !!d))];
  const lignes = await prisma.factureFormation.findMany({
    where: {
      ...FACTURE_HORS_ESSAI,
      avoirDeId: null,
      OR: [
        { id: { in: payees.map((f) => f.id) } },
        ...(devisIds.length ? [{ devisId: { in: devisIds } }] : []),
      ],
    },
    select: {
      id: true,
      devisId: true,
      statut: true,
      avoirDeId: true,
      activite: true,
      montantHtCents: true,
      emiseAt: true,
      // Date du solde (client sans SIREN : SIREN_PAR_SIRET_COMMISSIONNE_DEPUIS).
      paidAt: true,
      lignes: true,
      devis: {
        select: {
          acceptedAt: true,
          montantTotalHtCents: true,
          journeeIa: true,
          lignes: true,
          // Contrôle « devis antérieur à la présentation » (le même qu'à la signature).
          sentAt: true,
          createdAt: true,
          replacesDevisId: true,
        },
      },
      client: { select: { siren: true, siret: true, contactEmail: true } },
    },
  });
  const avoirsLignes = await prisma.factureFormation.findMany({
    where: { avoirDeId: { in: lignes.map((f) => f.id) }, ...(await horsGesteCommercial()) },
    select: {
      id: true,
      devisId: true,
      statut: true,
      avoirDeId: true,
      montantHtCents: true,
      emiseAt: true,
      lignes: true,
    },
  });
  const parId = new Map(lignes.map((f) => [f.id, f]));
  const totauxDevis = new Map<string, number>();
  for (const l of lignes) {
    if (l.devisId && l.devis) totauxDevis.set(l.devisId, l.devis.montantTotalHtCents);
  }
  const commandes = commandesSoldees([...lignes, ...avoirsLignes], totauxDevis);
  if (commandes.length === 0) return;
  // Contrat 2.6 : le SIRET de l'établissement qui commande (devis, sinon fiche client) et les
  // décisions de Williams sur les commandes « à attribuer ».
  const siretsDevis = await lireSiretsDevis([
    ...new Set(lignes.map((l) => l.devisId).filter((d): d is string => !!d)),
  ]);
  const decisions = await lireDecisionsAAttribuer(commandes.map((c) => c.factureCleId));
  const existantesToutes = await prisma.commissionApporteur.findMany({
    // Une commission ANNULÉE (avoir total) ne bloque ni la recréation sur la facture refaite, ni la
    // garde « deux apporteurs » : seul compte l'argent encore en jeu.
    where: { factureId: { in: commandes.flatMap((c) => c.factureIds) } },
    select: {
      id: true,
      factureId: true,
      apporteurId: true,
      parrainage: true,
      statut: true,
      montantCents: true,
      creeAt: true,
    },
  });
  const toutesCle = new Set(
    existantesToutes.map((e) => `${e.factureId}|${e.apporteurId}|${e.parrainage ? 1 : 0}`),
  );
  // Une ligne ne cesse de bloquer (facture refaite sous le même devis) que si la COMMANDE qu'elle
  // couvrait a été entièrement rendue au client par avoir — quelle que soit la facture du devis à
  // laquelle l'avoir est rattaché (`commandeRenduePourLaLigne`) — ET si la ligne est RÉELLEMENT
  // neutralisée (annulée, retenue, ou versée avec reprises égales à son montant). Sinon l'argent est
  // encore en jeu : une seconde commission le paierait deux fois (600 € + 600 € pour 2 000 €).
  const commandeDe = new Map<string, (typeof commandes)[number]>();
  for (const c of commandes) for (const id of c.factureIds) commandeDe.set(id, c);
  const rendue = (e: { factureId: string; creeAt: Date }): boolean => {
    const c = commandeDe.get(e.factureId);
    if (!c) return false;
    const membres = c.factureIds.map((id) => parId.get(id)).filter((x) => !!x);
    return commandeRenduePourLaLigne(membres, avoirsLignes, e.creeAt);
  };
  const versees = existantesToutes.filter((e) => e.statut === "versee");
  // Tour 2/2 (défaut 1) : une ligne versée n'est neutralisée que si ses reprises couvrent son
  // montant ET ses compléments vivants (`soldeDesLignesLiees`, source unique avec `avoir-client.ts`) :
  // une ligne reprise puis complétée bloque, jamais une ligne neuve à côté de son complément.
  const reprisesParLigne = new Map<string, number>();
  if (versees.length > 0) {
    const liees = await prisma.commissionApporteur.findMany({
      where: {
        palier: {
          in: versees.flatMap((e) => [
            `${PREFIXE_PALIER_REPRISE}${e.id}`,
            `${PREFIXE_PALIER_COMPLEMENT}${e.id}`,
          ]),
        },
      },
      select: { id: true, palier: true, montantCents: true, statut: true },
    });
    const complements = liees.filter((x) => (x.palier ?? "").startsWith(PREFIXE_PALIER_COMPLEMENT));
    const reprisesDesComplements = complements.length
      ? (
          await prisma.commissionApporteur.findMany({
            where: { palier: { in: complements.map((c) => `${PREFIXE_PALIER_REPRISE}${c.id}`) } },
            select: { id: true, palier: true, montantCents: true, statut: true },
          })
        ).filter((r) => complements.some((c) => r.palier === `${PREFIXE_PALIER_REPRISE}${c.id}`))
      : [];
    for (const e of versees) {
      const solde = soldeDesLignesLiees(
        e.id,
        [...liees, ...reprisesDesComplements],
        PREFIXE_PALIER_REPRISE,
      );
      reprisesParLigne.set(e.id, solde.reprisCents - solde.complementsCents);
    }
  }
  const neutralisee = (e: (typeof existantesToutes)[number]) =>
    ligneNeutralisee(e, reprisesParLigne.get(e.id) ?? 0);
  const existantes = existantesToutes.filter((e) => !(rendue(e) && neutralisee(e)));
  const cle = (f: string, a: string, p: boolean) => `${f}|${a}|${p ? 1 : 0}`;
  const dejaCle = new Set(existantes.map((e) => cle(e.factureId, e.apporteurId, e.parrainage)));
  // Une commission déjà créée sur n'importe quelle facture de la commande vaut pour la commande.
  const deja = {
    has: (_f: string, a: string, p: boolean, c: { factureIds: string[] }) =>
      c.factureIds.some((id) => dejaCle.has(cle(id, a, p))),
  };

  // SIREN de la commande : celui de la fiche client ; à défaut, les 9 premiers chiffres du SIRET de
  // la commande (devis, sinon fiche client : `siretDeLaCommande`) s'il passe la clé de Luhn. Un SIRET
  // de 14 chiffres faux ne donne aucun SIREN (pas de commission).
  const sirenDe = (f: (typeof lignes)[number]) => {
    const siret = siretDeLaCommande({
      devisSiret: f.devisId ? siretsDevis.get(f.devisId) : null,
      clientSiret: f.client?.siret,
    });
    const duSiret = siret && siretValide(siret) ? siret.slice(0, 9) : null;
    // SIRET du devis présent mais invalide : jamais de repli silencieux sur un autre SIRET, jamais de
    // commission automatique. Le SIREN ne sert qu'à retrouver les candidats de la ligne « à attribuer ».
    // Toute valeur non vide et non valable (longueur comprise) est un SIRET de devis invalide : jamais de
    // repli sur la fiche client.
    const devisSiret = f.devisId ? (siretsDevis.get(f.devisId) ?? "").replace(/\s+/g, "") : "";
    const devisInvalide = devisSiret !== "" && !siretValide(devisSiret);
    const clientSiret = siretNet(f.client?.siret);
    const duClient = clientSiret && siretValide(clientSiret) ? clientSiret.slice(0, 9) : null;
    if (devisInvalide) {
      return { siret, siren: f.client?.siren || duClient, tireDuSiret: false, devisInvalide };
    }
    return {
      siret,
      siren: f.client?.siren || duSiret,
      tireDuSiret: !f.client?.siren && !!duSiret,
      devisInvalide,
    };
  };
  // Ni SIREN ni SIRET : alertes regroupées (une requête pour tout le passage), puis on passe.
  await alerterSansSiren(
    commandes.flatMap((c) => {
      const f = parId.get(c.factureCleId);
      const signeeAt = f ? dateDeCommande(f) : null;
      if (!f || !signeeAt || sirenDe(f).siren) return [];
      return [
        { factureId: c.factureCleId, contactEmail: f.client?.contactEmail ?? null, signeeAt },
      ];
    }),
    maintenant,
  );

  for (const commande of commandes) {
    const f = parId.get(commande.factureCleId);
    if (!f) continue;
    const signeeAt = dateDeCommande(f);
    if (!signeeAt) continue;
    const { siret, siren, tireDuSiret, devisInvalide } = sirenDe(f);
    if (!siren) continue;
    const candidatesDuSiren = index.get(siren) ?? [];
    // SIREN tiré d'un SIRET et commande soldée avant la date fixe : jamais de commission
    // automatique (une facture sans date de paiement compte comme antérieure).
    // Choix prudent, volontaire : `some` (un acompte payé avant la date, solde après) suffit à envoyer la
    // commande « à attribuer ». Aucune commission indue ; la console tranche.
    const sirenParSiretAncien =
      tireDuSiret &&
      commande.factureIds.some((id) => {
        const paye = parId.get(id)?.paidAt;
        return !paye || paye.getTime() < SIREN_PAR_SIRET_COMMISSIONNE_DEPUIS.getTime();
      });
    const qui = presentationPourEtablissement(candidatesDuSiren, etablissements, signeeAt, siret);
    if (!qui) continue;
    // En cas de doute, la ligne « à attribuer » porte TOUS les candidats : toutes les présentations
    // du SIREN qui couvrent la commande à sa date, sans le contrôle de la date du devis.
    const tousLesCandidats = (...en: Array<{ id: string }>) => [
      ...new Set([
        ...en.map((c) => c.id),
        ...candidatesDuSiren
          .filter((c) => {
            // Jamais proposé en console : un candidat d'un AUTRE établissement, ou qui exclut celui de
            // la commande. Sans SIRET de commande, on ne peut rien écarter.
            const e = etablissements.get(c.id) ?? AVANT_2_6;
            // SIRET du devis invalide : l'établissement qui commande est inconnu, aucun filtre.
            if (!siret || devisInvalide) return true;
            if (e.exclus.includes(siret)) return false;
            return couvreToutLEntreprise(e) || e.siret === siret;
          })
          .filter((c) =>
            commandeCouverte({
              signeeAt,
              recueAt: c.recueAt,
              confirmee: c.confirmeeAt !== null,
              protegeeJusquAt: c.protegeeJusquAt,
              reservation: c.reservation ?? null,
              receptionDemandeAppel: c.receptionDemandeAppel ?? null,
            }),
          )
          .map((c) => c.id),
      ]),
    ];
    let p: (typeof presentations)[number];
    // Présentation NON confirmée : « Société première » est refait sous le verrou avant l'écriture.
    let controles = false;
    // La commande passe « à attribuer » plutôt que de donner une commission, mais seulement si une
    // commission naîtrait (décidé plus bas, après le calcul : jamais d'alerte pour 0 €).
    let aOuvrir: { motif: MotifAAttribuer; candidats: string[] } | null = null;
    if ("aAttribuer" in qui) {
      // Jamais de perte silencieuse : la commande attend le choix de Williams.
      const d = decisions.get(commande.factureCleId);
      if (!d) {
        // Chaque candidat est l'entreprise qui commande : aucune commission ne peut naître, rien à choisir.
        let tousPropres = false;
        try {
          const sirens = await prisma.apporteurReseau.findMany({
            where: { id: { in: qui.candidats.map((c) => c.apporteurId) } },
            select: { id: true, siren: true },
          });
          const sirensParId = new Map(sirens.map((x) => [x.id, x.siren]));
          tousPropres =
            qui.candidats.length > 0 &&
            qui.candidats.every((c) =>
              memeEntrepriseQueLApporteur(sirensParId.get(c.apporteurId), siren, c.siren),
            );
        } catch (err) {
          signalerErreurReseau("contrôle du SIREN des candidats (lecture)", err);
          continue;
        }
        if (tousPropres) {
          await alerterPropreEntreprise(commande.factureCleId, maintenant);
          continue;
        }
        await ouvrirAAttribuer({
          factureId: commande.factureCleId,
          siren,
          siret,
          candidats: qui.candidats.map((c) => c.id),
        });
        await alerterAAttribuer(
          commande.factureCleId,
          siren,
          maintenant,
          devisInvalide
            ? "siret-devis-invalide"
            : sirenParSiretAncien
              ? "siren-par-siret"
              : undefined,
        );
        continue;
      }
      const choisie = d.presentationId
        ? qui.candidats.find((c) => c.id === d.presentationId)
        : null;
      if (!d.decidee || d.aucune || !choisie) continue;
      p = choisie;
    } else {
      p = qui.presentation;
      const commissionDe = (apporteurId: string) =>
        existantes.some(
          (e) =>
            e.apporteurId === apporteurId &&
            !e.parrainage &&
            commande.factureIds.includes(e.factureId),
        );
      const dejaUneCommission = commissionDe(p.apporteurId);
      const d = decisions.get(commande.factureCleId);
      if (d && !dejaUneCommission) {
        // Une ligne « à attribuer » existe : la décision de la console l'emporte TOUJOURS, que la
        // présentation soit confirmée ou non. « Aucune » est définitif ; une attribution donne UNE
        // commission ; tant qu'elle n'est pas prise, rien ne naît.
        if (!d.decidee || d.aucune) continue;
        const choisie = candidatesDuSiren.find((c) => c.id === d.presentationId);
        if (!choisie) continue;
        p = choisie;
      } else if (dejaUneCommission) {
        // Une commission déjà née n'est jamais touchée : aucun contrôle, rien n'est ouvert.
      } else if (devisInvalide) {
        aOuvrir = { motif: "siret-devis-invalide", candidats: tousLesCandidats(p) };
      } else if (sirenParSiretAncien) {
        aOuvrir = { motif: "siren-par-siret", candidats: tousLesCandidats(p) };
      } else if (p.reservation && p.confirmeeAt === null) {
        // Mêmes contrôles qu'à la signature. Panne de lecture : reporté au passage suivant, rien
        // n'est créé ni conclu.
        try {
          // Les deux étapes raisonnent sur la MÊME présentation : relue, elle a pu être validée.
          const rel = await relirePresentation(p.id);
          if (rel.confirmeeAt) {
            marquerConfirmee(p, rel);
          } else {
            controles = true;
            if (f.devis) {
              const { emisAt, inopposables, chaineLisible } = await dateEmissionOpposable(
                f.devis,
                candidatesDuSiren,
              );
              if (!chaineLisible) {
                aOuvrir = { motif: "devis-illisible", candidats: tousLesCandidats(p) };
              } else if (emisAt) {
                // Le résultat de la signature : la même recherche, avec la date du devis.
                const avecDate = presentationPourEtablissement(
                  candidatesDuSiren,
                  etablissements,
                  signeeAt,
                  siret,
                  emisAt,
                  inopposables,
                );
                if (!avecDate) {
                  aOuvrir = { motif: "devis", candidats: tousLesCandidats(p) };
                } else if ("aAttribuer" in avecDate) {
                  aOuvrir = {
                    motif: "devis",
                    candidats: tousLesCandidats(p, ...avecDate.candidats),
                  };
                } else if (avecDate.presentation.id !== p.id) {
                  // La date écarte `p` mais une autre présentation couvre la commande : c'est elle,
                  // comme à la signature, et ses propres contrôles sont rejoués.
                  const q = avecDate.presentation;
                  p = q;
                  controles = false;
                  if (!commissionDe(q.apporteurId) && q.reservation && q.confirmeeAt === null) {
                    const relQ = await relirePresentation(q.id);
                    if (relQ.confirmeeAt) marquerConfirmee(q, relQ);
                    else controles = true;
                  }
                }
              }
            }
          }
        } catch (err) {
          signalerErreurReseau("contrôles de la commission (lecture)", err);
          continue;
        }
      }
    }
    // Même SIREN que l'apporteur (client de la commande OU présentation retenue) : aucune commission, aucune
    // vigilance, aucune part de parrain, aucune ligne « à attribuer ». Une commission DÉJÀ née n'est jamais
    // touchée. Panne de lecture : rien n'est créé, le passage suivant recommence.
    if (!deja.has(f.id, p.apporteurId, false, commande)) {
      let propre: boolean;
      try {
        propre = memeEntrepriseQueLApporteur(
          await lireSirenApporteur(prisma, p.apporteurId),
          siren,
          p.siren,
        );
      } catch (err) {
        signalerErreurReseau("contrôle du SIREN de l'apporteur (lecture)", err);
        continue;
      }
      if (propre) {
        await alerterPropreEntreprise(commande.factureCleId, maintenant);
        continue;
      }
    }
    // Règle du 25/11 : maintenance, abonnement, hébergement, licence sur la même facture que la
    // mise en service = 0 € ; seule la mise en service donne 15 %.
    const avoirsActifs = avoirsLignes.filter(
      (a) =>
        a.statut !== "brouillon" &&
        a.statut !== "annulee" &&
        a.avoirDeId !== null &&
        commande.factureIds.includes(a.avoirDeId),
    );
    const recurrentCents = f.devis?.journeeIa
      ? 0
      : htLignesRecurrentesRestantesCents(
          f.devis ? f.devis.lignes : f.lignes,
          avoirsActifs.map((a) => a.lignes),
          lignes
            .filter(
              (m) =>
                commande.factureIds.includes(m.id) &&
                m.avoirDeId === null &&
                m.statut !== "brouillon" &&
                m.statut !== "annulee",
            )
            .map((m) => m.lignes),
        );
    // Plafond strict (26/11) : jamais plus que « total HT du devis − récurrent brut du devis »,
    // APRÈS le calcul ci-dessus (prorata des avoirs partiels, avoir annulé…), qui reste en place.
    const plafondBase = plafondBaseCommissionnableCents(
      f.devis ? f.devis.montantTotalHtCents : f.montantHtCents,
      f.devis ? f.devis.lignes : f.lignes,
      f.devis?.journeeIa === true,
    );
    const baseCommissionnable = Math.min(
      Math.max(0, commande.baseApresAvoirsCents - recurrentCents),
      plafondBase,
    );
    // Grille de la version signée par l'apporteur (décision du 27/11) ; un avenant 2.8
    // ENREGISTRÉ bascule à sa date d'effet (art. 13.5), pas avant.
    const grille = grilleDeLaCommande({
      signature: p.apporteur.signatureApporteur,
      declareeAt: p.recueAt,
      commandeSigneeAt: signeeAt,
      avenant28EffetAt: dateEffetAvenant(avenants.get(p.apporteurId)),
    });
    // Développement web (grille v3) : jamais de commission rétroactive avant la date d'effet.
    if (
      grille === "v3" &&
      f.activite === "site_web" &&
      signeeAt < DEVELOPPEMENT_WEB_COMMISSIONNE_DEPUIS
    )
      continue;
    // Journée IA : repérée par `devis.journee_ia` (aucune valeur d'énumération nouvelle).
    // La règle appliquée est posée à la création (relevé mensuel, lot R) : le calcul est celui
    // d'avant, seul un code est ajouté. Jamais rétroactif.
    const baseAvantPlafond = Math.max(0, commande.baseApresAvoirsCents - recurrentCents);
    let regle: RegleAppliquee | null = null;
    let calc: CalculCommission;
    let palierAQualifier: string | null = null;
    if (grille === null) {
      calc = { statut: "a_qualifier" };
    } else if (f.devis?.journeeIa === true) {
      // Point 17 : la grille signée décide. En v2 la Journée IA est hors grille (A1.7) : « à
      // qualifier », palier « hors-grille », circuit A1.7 (60 jours, alertes), jamais 500 € ni 0 €.
      const ji = commissionJourneeIaSelonGrille({
        grille,
        activite: (f.activite ?? null) as ActiviteCommission | null,
        lignes: f.devis.lignes,
        netHtCents: commande.baseApresAvoirsCents,
      });
      calc = ji.calcul;
      palierAQualifier = ji.palierAQualifier;
      regle = ji.palierAQualifier === null ? "journee_ia" : null;
    } else {
      // Conférences (A1.4 bis, 500 € chacune) : le nombre vient des lignes du devis. Illisible →
      // « à qualifier », jamais 500 € ni 0 € en silence (si la grille ne paie rien, le nombre est sans objet).
      const activiteCommission = (f.activite ?? null) as ActiviteCommission | null;
      const conference = activiteCommission === "conference";
      const quantiteConf = conference
        ? analyserLignesConference(f.devis ? f.devis.lignes : f.lignes).quantite
        : null;
      const r = calculerCommissionSelonGrilleAvecRegle({
        activite: activiteCommission,
        factureHtCents: baseCommissionnable,
        palier: null,
        ...(quantiteConf !== null ? { quantite: quantiteConf } : {}),
        signeeAt,
        grille,
      });
      if (conference && quantiteConf === null && r.calcul.statut === "calculee") {
        calc = { statut: "a_qualifier" };
      } else {
        calc = r.calcul;
        regle = regleApresPlafond(r.regle, baseAvantPlafond, plafondBase);
      }
    }
    const versionContrat = versionContratSignee(p.apporteur.signatureApporteur);
    if (calc.statut === "aucune") continue;
    // JAMAIS deux apporteurs commissionnés pour une même entreprise : si une autre personne a déjà
    // une commission (hors part de parrain) sur cette commande, rien n'est créé et Williams tranche.
    if (
      existantes.some(
        (e) =>
          e.apporteurId !== p.apporteurId &&
          !e.parrainage &&
          commande.factureIds.includes(e.factureId),
      )
    ) {
      await alerterDeuxApporteurs(commande.factureCleId, siren, maintenant);
      continue;
    }
    // La commande passe « à attribuer » (contrôle bloquant ou doute) : rien n'est créé.
    if (aOuvrir) {
      await ouvrirAAttribuer({
        factureId: commande.factureCleId,
        siren,
        siret,
        candidats: aOuvrir.candidats,
      });
      await alerterAAttribuer(commande.factureCleId, siren, maintenant, aOuvrir.motif);
      continue;
    }
    if (!deja.has(f.id, p.apporteurId, false, commande)) {
      // Aucune commission sans SIREN actif (les deux chemins). Rien n'est marqué ni supprimé : la
      // commission naîtra au passage suivant, quand l'entreprise redevient active ou qu'un justificatif
      // conforme arrive. Le relevé a jusqu'à 7 jours de retard, rattrapé par l'autofacture.
      try {
        if (await entrepriseApporteurBloquee(prisma, p.apporteurId, maintenant)) {
          await alerteInterne({
            jobId: `apporteur-commission-registre-ferme-${commande.factureCleId}-${p.apporteurId}`,
            code: "apporteur_commission_registre_ferme",
            titre:
              "Commission en attente : l'entreprise de l'apporteur n'est plus active au registre",
            message:
              "Une commande payée porte une commission dont l'apporteur a une entreprise fermée au registre public, sans justificatif d'immatriculation récent. Aucune commission n'a été créée. Elle naîtra au prochain passage si l'entreprise redevient active ou si un justificatif conforme est jugé.",
            cibleType: "FactureFormation",
            cibleId: commande.factureCleId,
            maintenant,
          });
          continue;
        }
      } catch (err) {
        signalerErreurReseau("contrôle du registre de l'apporteur avant écriture (lecture)", err);
        continue;
      }
    }
    if (grille === null)
      // ESCALADE, jamais un 0 € silencieux : la ligne naît « à qualifier » (ci-dessous) et Williams
      // est prévenu une fois.
      await alerteInterne({
        jobId: `apporteur-grille-inconnue-${commande.factureCleId}-${p.apporteurId}`,
        code: "apporteur_grille_inconnue",
        titre: "Commission à calculer à la main : version du contrat signé inconnue",
        message: `Une commande payée de l'entreprise SIREN ${siren} revient à un apporteur dont la version de contrat signée n'a pas de grille connue. La commission est « à qualifier » : ${MESSAGE_GRILLE_INCONNUE} (Apporteurs › Commissions).`,
        cibleType: "FactureFormation",
        cibleId: commande.factureCleId,
        niveau: "critique",
        maintenant,
      });
    const base = {
      presentationId: p.id,
      factureId: commande.factureCleId,
      activite: f.activite ?? "inconnue",
      factureHtCents: baseCommissionnable,
    };

    // La commission de l'apporteur.
    let filleulCreeCeTour = false;
    const bloquantes = existantes.filter(
      (e) =>
        e.apporteurId === p.apporteurId &&
        !e.parrainage &&
        commande.factureIds.includes(e.factureId),
    );
    if (bloquantes.length > 0 && bloquantes.every(neutralisee)) {
      // Jamais de blocage SILENCIEUX : la commande est de nouveau soldée, la seule commission de
      // l'apporteur est neutralisée, mais la commande n'est pas entièrement rendue. Williams
      // tranche (une alerte, une fois) ; rien n'est créé à l'aveugle.
      await alerteInterne({
        jobId: `apporteur-commande-bloquee-${commande.factureCleId}-${p.apporteurId}`,
        code: "apporteur_commande_bloquee",
        titre: "Commande de nouveau payée, commission neutralisée : à trancher",
        message: `Une commande payée de l'entreprise SIREN ${siren} porte une commission annulée, retenue ou reprise, alors que la commande n'a pas été entièrement rendue au client. Aucune nouvelle commission n'a été créée. À trancher dans la console (Apporteurs › Commissions).`,
        cibleType: "FactureFormation",
        cibleId: commande.factureCleId,
        maintenant,
      });
    }
    // Lecture de l'examen en panne : la commission d'une présentation née d'un appel attend (ni créée ni versée par défaut).
    if (examenEnPanne && p.receptionDemandeAppel) {
      enAttenteExamen.add(p.id);
      continue;
    }
    if (!deja.has(f.id, p.apporteurId, false, commande)) {
      // Contrôle du SIREN JUSTE avant l'écriture, sur le chemin direct comme sous le verrou (relu là avec `tx`). La garde registre ci-dessus est lue juste avant, hors transaction.
      if (!controles) {
        try {
          if (
            memeEntrepriseQueLApporteur(
              await lireSirenApporteur(prisma, p.apporteurId),
              siren,
              p.siren,
            )
          ) {
            await alerterPropreEntreprise(commande.factureCleId, maintenant);
            continue;
          }
        } catch (err) {
          signalerErreurReseau("contrôle du SIREN de l'apporteur avant écriture (lecture)", err);
          continue;
        }
      }
      try {
        const v =
          calc.statut === "calculee"
            ? await statutApresVigilance(p.apporteurId, calc.montantCents, maintenant)
            : null;
        const ecrire = (db: Pick<typeof prisma, "commissionApporteur">) =>
          db.commissionApporteur.create({
            data:
              calc.statut === "calculee" && v
                ? {
                    ...base,
                    apporteurId: p.apporteurId,
                    palier: calc.palier,
                    prixPublicHtCents: calc.prixPublicCents,
                    montantCents: calc.montantCents,
                    statut: v.statut,
                    regleAppliquee: regle,
                    versionContrat,
                  }
                : {
                    ...base,
                    apporteurId: p.apporteurId,
                    statut: "a_qualifier",
                    palier: palierAQualifier,
                  },
            select: { id: true },
          });
        if (controles) {
          // Sous le verrou par SIREN de la saisie et des prises en charge, en Read Committed : le
          // verrou est pris D'ABORD, chaque lecture qui suit voit donc ce qui a été validé pendant
          // l'attente. Relus sous le verrou : une ligne « à attribuer » (sa décision l'emporte,
          // la relecture ne la lève jamais), la confirmation, puis « Société première ». La clé
          // unique de la commission reste le dernier rempart (P2002, absorbé plus bas).
          const factureIds = commande.factureIds;
          const presentation = p;
          let verdict: "cree" | "societe" | "ligne" | "propre" | "ecartee";
          try {
            verdict = await prisma.$transaction(async (tx) => {
              await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${presentation.siren}`}))`;
              // Appel non retenu ou présentation démentie depuis la lecture du passage : rien ne naît.
              if (await presentationEcarteeSousVerrou(tx, presentation.id, examenOk))
                return "ecartee" as const;
              // SIREN de l'apporteur relu APRÈS le verrou : il a pu être renseigné pendant l'attente.
              if (
                memeEntrepriseQueLApporteur(
                  await lireSirenApporteur(tx, presentation.apporteurId),
                  siren,
                  presentation.siren,
                )
              )
                return "propre" as const;
              const ligne = await tx.commandeAAttribuer.findFirst({
                where: { factureId: { in: factureIds } },
                select: { factureId: true },
              });
              if (ligne) return "ligne" as const;
              const rel = await tx.presentationEntreprise.findUnique({
                where: { id: presentation.id },
                select: { confirmeeAt: true },
              });
              if (!rel) throw new Error("présentation illisible");
              if (!rel.confirmeeAt && (await societePremiere(presentation, tx)))
                return "societe" as const;
              await ecrire(tx);
              return "cree" as const;
            }, OPTIONS_READ_COMMITTED);
          } catch (err) {
            if (estDoublon(err)) throw err;
            if (err instanceof LectureExamenImpossible) enAttenteExamen.add(presentation.id);
            signalerErreurReseau("contrôle Société première de la commission (lecture)", err);
            continue;
          }
          if (verdict === "ecartee") continue;
          if (verdict === "propre") {
            await alerterPropreEntreprise(commande.factureCleId, maintenant);
            continue;
          }
          // Une ligne est née entre-temps : sa décision fera foi au passage suivant.
          if (verdict === "ligne") continue;
          if (verdict === "societe") {
            await ouvrirAAttribuer({
              factureId: commande.factureCleId,
              siren,
              siret,
              candidats: tousLesCandidats(p),
            });
            await alerterAAttribuer(commande.factureCleId, siren, maintenant, "societe");
            continue;
          }
        } else {
          // Chemin direct : même verrou, même relecture, même transaction que l'écriture.
          if ((await ecrireSousVerrouDeLAppel(p, examenOk, ecrire)) === "ecartee") continue;
        }
        if (v?.demander && (await demanderVigilance(p.apporteurId, "premiere")) !== "deja") {
          bilan.vigilancesDemandees += 1;
        }
        bilan.commissionsCreees += 1;
        filleulCreeCeTour = true;
      } catch (err) {
        if (err instanceof LectureExamenImpossible) {
          // Chemin direct : la lecture de l'examen a échoué sous le verrou, rien n'est écrit pour cette présentation.
          enAttenteExamen.add(p.id);
          signalerErreurReseau("lecture de l'examen avant la commission", err);
          continue;
        }
        if (!estDoublon(err)) throw err;
      }
    }

    // La part du parrain (un seul niveau), dans les 6 mois de la signature du filleul.
    const { parrainId, signeParSocieteAt } = p.apporteur;
    if (!parrainId || !signeParSocieteAt || !dansFenetreParrainage(signeParSocieteAt, signeeAt))
      continue;
    if (deja.has(f.id, parrainId, true, commande)) continue;
    // Une part de parrain annulée (avoir total) ne renaît qu'à côté d'une commission du filleul
    // VIVANTE sur la commande : créée dans CE passage, ou déjà là et non neutralisée (un passage
    // précédent a pu créer le filleul puis échouer sur le parrain). Jamais seule à côté d'un
    // filleul repris ou retenu (même résultat avant/après).
    const filleulVivant =
      filleulCreeCeTour || (bloquantes.length > 0 && !bloquantes.every(neutralisee));
    if (!filleulVivant && commande.factureIds.some((id) => toutesCle.has(`${id}|${parrainId}|1`)))
      continue;
    // Si c'est l'entreprise du PARRAIN qui commande, pas de part (la commission du filleul reste normale).
    // Panne de lecture : rien n'est créé, le passage suivant recommence.
    try {
      if (memeEntrepriseQueLApporteur(await lireSirenApporteur(prisma, parrainId), siren, p.siren))
        continue;
    } catch (err) {
      signalerErreurReseau("contrôle du SIREN du parrain (lecture)", err);
      continue;
    }
    // Même garde registre que pour l'apporteur direct : pas de part de parrain si l'entreprise du
    // PARRAIN est fermée au registre sans justificatif récent. Rien n'est écrit ni marqué : la part
    // naîtra au passage suivant (`deja` reste faux). Lecture en panne : on passe, sans alerte.
    try {
      if (await entrepriseApporteurBloquee(prisma, parrainId, maintenant)) {
        await alerteInterne({
          jobId: `apporteur-commission-registre-ferme-parrain-${commande.factureCleId}-${parrainId}`,
          code: "apporteur_commission_registre_ferme",
          titre:
            "Part de parrainage en attente : l'entreprise du parrain n'est plus active au registre",
          message:
            "Une commande payée porte une part de parrainage dont le parrain a une entreprise fermée au registre public, sans justificatif d'immatriculation récent. Aucune part n'a été créée. Elle naîtra au prochain passage si l'entreprise redevient active ou si un justificatif conforme est jugé.",
          cibleType: "FactureFormation",
          cibleId: commande.factureCleId,
          maintenant,
        });
        continue;
      }
    } catch (err) {
      signalerErreurReseau("contrôle du registre du parrain avant écriture (lecture)", err);
      continue;
    }
    try {
      if (calc.statut === "calculee") {
        const part = partParrainage({
          commissionFilleulCents: calc.montantCents,
          filleulSigneAt: signeParSocieteAt,
          commandeSigneeAt: signeeAt,
        });
        const v = await statutApresVigilance(parrainId, part, maintenant);
        // Version signée par le PARRAIN (un apporteur signé), pas celle du filleul.
        const parrain = await prisma.apporteurReseau.findUnique({
          where: { id: parrainId },
          select: { signatureApporteur: true },
        });
        // Même transaction, même verrou que la commission du filleul : un appel devenu non retenu entre-temps l'écarte.
        const sortie = await ecrireSousVerrouDeLAppel(p, examenOk, (tx) =>
          tx.commissionApporteur
            .create({
              data: {
                ...base,
                apporteurId: parrainId,
                parrainage: true,
                montantCents: part,
                statut: v.statut,
                regleAppliquee: "parrainage_10",
                versionContrat: versionContratSignee(parrain?.signatureApporteur),
              },
              select: { id: true },
            })
            .then(() => undefined),
        );
        if (sortie === "ecartee") continue;
        if (v.demander && (await demanderVigilance(parrainId, "premiere")) !== "deja") {
          bilan.vigilancesDemandees += 1;
        }
      } else {
        const sortie = await ecrireSousVerrouDeLAppel(p, examenOk, (tx) =>
          tx.commissionApporteur
            .create({
              data: { ...base, apporteurId: parrainId, parrainage: true, statut: "a_qualifier" },
              select: { id: true },
            })
            .then(() => undefined),
        );
        if (sortie === "ecartee") continue;
      }
      bilan.partsParrainage += 1;
    } catch (err) {
      if (err instanceof LectureExamenImpossible) {
        enAttenteExamen.add(p.id);
        signalerErreurReseau("lecture de l'examen avant la part du parrain", err);
        continue;
      }
      if (!estDoublon(err)) throw err;
    }
  }
  if (enAttenteExamen.size > 0) await alerterLectureExamen(enAttenteExamen.size, maintenant);
}

// (d) ─────────────────────────────────────────────────────────────────────

async function etapeVigilance(maintenant: Date, bilan: BilanPassageReseau): Promise<void> {
  // Commissions en attente : libérées si les pièces sont là, sinon demande (une fois).
  const enAttente = await prisma.commissionApporteur.groupBy({
    by: ["apporteurId"],
    where: { statut: "en_attente_vigilance" },
    _count: { _all: true },
  });
  for (const g of enAttente) {
    if (await piecesVigilanceValides(g.apporteurId, maintenant)) {
      bilan.liberees += await libererSiPiecesValides(g.apporteurId, maintenant);
    } else if ((await demanderVigilance(g.apporteurId, "premiere")) !== "deja") {
      bilan.vigilancesDemandees += 1;
    } else if (await relancerVigilance(g.apporteurId, maintenant)) {
      bilan.relancesVigilance += 1;
    }
  }
  // Renouvellement : 15 jours avant l'échéance de l'attestation conforme, une fois par échéance.
  const aRenouveler = await prisma.pieceApporteur.findMany({
    where: {
      type: "vigilance",
      statut: "conforme",
      remplaceeAt: null,
      expireAt: { gt: maintenant, lte: ajouterJours(maintenant, RENOUVELLEMENT_VIGILANCE_JOURS) },
      apporteur: { statut: "signe" },
    },
    select: { apporteurId: true, expireAt: true },
  });
  for (const p of aRenouveler) {
    if ((await demanderVigilance(p.apporteurId, "renouvellement", p.expireAt!)) !== "deja") {
      bilan.vigilancesDemandees += 1;
    }
  }
}

// (e) ─────────────────────────────────────────────────────────────────────

async function etapeCommandeSignee(maintenant: Date, bilan: BilanPassageReseau): Promise<void> {
  const presentations = await lirePresentationsProtegees();
  if (presentations.length === 0) return;
  const index = parSiren(presentations);
  // Borne basse des devis (L8) : 30 jours, ou plus loin si une réservation non validée remonte
  // plus haut (un devis signé pendant la réservation peut être saisi tard). Une présentation SANS
  // réservation garde la limite de 30 jours (filtrée plus bas, par présentation).
  const limite30 = ajouterJours(maintenant, -FENETRE_COMMANDE_SIGNEE_JOURS);
  // `appel_v4` : une commande signée entre la réception de la demande et la déclaration compte ; la borne descend à la
  // réception (`debutDeLIntervalle`, jamais plus tard que la saisie).
  const recuesReservations = presentations
    .filter((p) => p.reservation)
    .map((p) => debutDeLIntervalle(p.recueAt, p.receptionDemandeAppel));
  const borneBasse = new Date(Math.min(limite30.getTime(), ...recuesReservations));
  const devis = await prisma.devis.findMany({
    where: {
      acceptedAt: { not: null, gte: borneBasse, lte: maintenant },
      client: { siren: { in: [...index.keys()] } },
    },
    select: {
      id: true,
      acceptedAt: true,
      sentAt: true,
      createdAt: true,
      replacesDevisId: true,
      client: { select: { siren: true, siret: true } },
    },
  });
  const etablissements = await lireEtablissements(presentations.map((p) => p.id));
  const siretsDevis = await lireSiretsDevis(devis.map((d) => d.id));
  for (const d of devis) {
    // MÊME source que la facture (relecture de a1) : `siretDeLaCommande`.
    const hors30Jours = d.acceptedAt!.getTime() < limite30.getTime();
    // Sans réservation à valider, la fenêtre reste de 30 jours : on ne cherche pas la présentation
    // d'un devis plus ancien que cela parmi les seules présentations protégées.
    const candidates = (index.get(d.client.siren ?? "") ?? []).filter(
      (c) => !hors30Jours || c.reservation,
    );
    const { emisAt, inopposables } = await dateEmissionOpposable(d, candidates);
    const qui = presentationPourEtablissement(
      candidates,
      etablissements,
      d.acceptedAt!,
      siretDeLaCommande({ devisSiret: siretsDevis.get(d.id), clientSiret: d.client.siret }),
      // L7 : la date d'émission ne joue que pour une réservation non validée ; le paiement applique
      // le même contrôle (`etapeCommissions`).
      emisAt,
      inopposables,
    );
    // À attribuer : l'annonce attend le choix de Williams (aucune donnée ne part à l'aveugle).
    if (!qui || "aAttribuer" in qui) continue;
    const p = qui.presentation;
    // Règle par rendez-vous : une commande signée PENDANT la réservation (sans rendez-vous tenu).
    // La commission est due ; si la réservation court encore (ou vient de s'achever, signature avant
    // le terme), l'entreprise est validée à la date de signature (six mois). Williams en est averti
    // en console, UNE fois par devis. L'apporteur reçoit l'ANNONCE DE VALIDATION (idempotente, une
    // seule par présentation) ; jamais l'e-mail « commande signée » pour cette commande.
    // Validée par CETTE commande à un passage précédent (l'alerte avait pu échouer) : la
    // présentation est désormais `confirmee`, mais l'e-mail « commande signée » ne part jamais
    // pour elle ; l'alerte interne est retentée (idempotente) jusqu'à ce qu'elle parte.
    const valideeLe = p.reservation ? null : await valideeParCommandeLe(p.id);
    const dejaValidee = valideeLe !== null && d.acceptedAt!.getTime() <= valideeLe.getTime();
    if (p.reservation || dejaValidee) {
      // Réservation en cours, OU échue sans validation (jamais confirmée) avec une signature
      // entre la saisie et le terme (la couverture de `presentationPourEtablissement` l'a déjà vérifié).
      const rattrapable =
        p.statut === "terminee" && p.confirmeeAt === null && !!p.reservation?.echueAt;
      const issue = { societePremiere: false };
      const validee =
        dejaValidee ||
        ((p.statut === "reservee" || rattrapable) &&
          (await validerParCommande(p.id, p.apporteurId, d.acceptedAt!, maintenant, issue)));
      if (issue.societePremiere) {
        // La Société était là avant : rien n'est validé, rien n'est annoncé à l'apporteur, et
        // surtout aucune « commission due ». Williams répond « Pas disponible ».
        await alerteInterne({
          jobId: `apporteur-commande-societe-premiere-${d.id}`,
          code: "apporteur_commande_societe_premiere",
          titre: `Société première, répondre « Pas disponible » : ${p.denomination}`,
          message: `${p.denomination} a signé une commande le ${dateEnClair(d.acceptedAt!)}, mais la déclaration de l'apporteur a été reçue pendant une prise en charge de la Société (art. 3.5). Société première : aucune validation n'est enregistrée et l'apporteur n'est pas prévenu. Répondre « Pas disponible » à la déclaration en console.`,
          cibleType: "PresentationEntreprise",
          cibleId: p.id,
          maintenant,
        });
        continue;
      }
      if (validee && !dejaValidee) {
        bilan.validationsParCommande += 1;
        p.statut = "confirmee";
        p.reservation = null;
        // Le contrat 2.8 (art. 3.2) veut que l'apporteur soit prévenu : UNE annonce, idempotente.
        await annoncerValidation(p.id, p.apporteurId);
      } else if (dejaValidee && valideeLe) {
        // Annonce échouée à un passage précédent : retentée, mais seulement si la validation est
        // récente (pas d'annonce en retard pour les anciennes).
        if (
          ajouterJoursOuvres(valideeLe, RELANCE_ANNONCE_JOURS_OUVRES).getTime() >
          maintenant.getTime()
        )
          await annoncerValidation(p.id, p.apporteurId);
      }
      await alerteInterne({
        jobId: `apporteur-commande-en-reservation-${d.id}`,
        code: "apporteur_commande_en_reservation",
        titre: `Commande signée pendant la réservation : ${p.denomination}`,
        message: `${p.denomination} a signé une commande le ${dateEnClair(d.acceptedAt!)}, pendant la réservation de l'apporteur et sans rendez-vous tenu. ${
          validee
            ? `L'entreprise est validée à la date de signature : la protection de six mois part de ce jour. La commission est due à la facture soldée.`
            : `La validation n'a pas pu être enregistrée (déjà traitée, contrat de l'apporteur terminé, ou autre déclaration sur la même entreprise) : aucune commission n'est promise. À la facture soldée, les mêmes contrôles qu'à la signature s'appliquent et la commande passe « à attribuer » s'ils bloquent ; vérifiez la fiche en console.`
        }`,
        cibleType: "PresentationEntreprise",
        cibleId: p.id,
        maintenant,
      });
      continue;
    }
    // Cette commande a été traitée en console pendant la réservation : pas d'e-mail à l'apporteur.
    if (await dejaEnvoye(`apporteur-commande-en-reservation-${d.id}`)) continue;
    const jobId = `apporteur-commande-signee-${d.id}-${p.apporteurId}`;
    if (await dejaEnvoye(jobId)) continue;
    const r = await envoyer({
      gabarit: "apporteur-commande-signee",
      destinataire: decryptPii(p.apporteur.email) ?? "",
      payload: {
        contactName: [decryptPii(p.apporteur.prenom), decryptPii(p.apporteur.nom)]
          .filter(Boolean)
          .join(" "),
        entreprise: p.denomination,
        ...(await auDixPourEmail(p.apporteurId, maintenant)),
      },
      entityType: "PresentationEntreprise",
      entityId: p.id,
      jobId,
    });
    // « en-validation » = e-mail retenu en attente, pas parti : il n'est pas compté comme envoyé.
    if (r === "envoye") bilan.commandesSigneesAnnoncees += 1;
  }
}

// (g) ─────────────────────────────────────────────────────────────────────

/** Sentinelle : annule la transaction sans être une erreur. */
class Annule extends Error {}

/**
 * Valide la réservation par une commande signée : écriture CONDITIONNELLE sur la ligne (pas déjà
 * validée) puis sur la présentation (`reservee`, ou `terminee` jamais confirmée pour le rattrapage),
 * dans une transaction qui s'annule si l'une des deux perd. Les six mois partent de la date de
 * signature. Rend vrai si CE passage gagne.
 *
 * Réservation ÉCHUE (rattrapage) : la ligne garde son `echueAt` ; la signature doit être au plus
 * tard au terme. Refus si l'apporteur est résilié (sauf réservations maintenues), ou si une AUTRE déclaration occupe l'entreprise
 * (alerte critique : Williams tranche).
 */
async function validerParCommande(
  presentationId: string,
  apporteurId: string,
  signeeAt: Date,
  maintenant: Date,
  issue: { societePremiere: boolean } = { societePremiere: false },
): Promise<boolean> {
  let conflit = false;
  // Lu AVANT la transaction (`lireAttributionsMaintenues`) ; coûte une lecture, seulement si le contrat est résilié.
  const maintenue = await lireAttributionsMaintenues(apporteurId);
  try {
    const validee = await prisma.$transaction(async (tx) => {
      const ligne = await tx.presentationReservation.findUnique({
        where: { presentationId },
        select: { reserveeJusquAt: true, echueAt: true, valideeAt: true },
      });
      if (!ligne || ligne.valideeAt) return false;
      // Une ligne échue ne se valide que si la signature tombe au plus tard au terme.
      if (ligne.echueAt && !(signeeAt.getTime() <= ligne.reserveeJusquAt.getTime())) return false;
      const p = await tx.presentationEntreprise.findUnique({
        where: { id: presentationId },
        select: {
          id: true,
          siren: true,
          apporteurId: true,
          statut: true,
          confirmeeAt: true,
          recueAt: true,
        },
      });
      if (!p || p.confirmeeAt) return false;
      // Art. 3.5 : même contrôle que `validation-rendez-vous.ts`. Une déclaration reçue pendant une
      // prise en charge de la Société est postérieure : elle ne se valide jamais contre elle, pas
      // non plus par un devis signé. Évalué à la date de réception, avant toute écriture.
      if (await societePremiere(p, tx)) {
        issue.societePremiere = true;
        return false;
      }
      const rattrapage = p.statut === "terminee";
      if (rattrapage && !ligne.echueAt) return false; // terminée par résiliation : rien à rattraper
      if (p.statut !== "reservee" && !rattrapage) return false;
      const apporteur = await tx.apporteurReseau.findUnique({
        where: { id: p.apporteurId },
        select: { statut: true },
      });
      if (apporteur?.statut === "resilie" && !maintenue) return false;
      if (rattrapage && (await rattrapageEnConflit(tx, p, maintenant))) {
        conflit = true;
        return false;
      }
      const r = await tx.presentationReservation.updateMany({
        where: { presentationId, valideeAt: null },
        data: { valideeAt: maintenant, validationSource: "commande", valideeParId: "systeme" },
      });
      if (r.count !== 1) return false;
      const q = await tx.presentationEntreprise.updateMany({
        where: { id: presentationId, statut: { in: ["reservee", "terminee"] }, confirmeeAt: null },
        data: {
          statut: "confirmee",
          confirmeeAt: signeeAt,
          protegeeJusquAt: finDeProtectionRendezVous(signeeAt),
        },
      });
      if (q.count !== 1) throw new Annule();
      return true;
    });
    if (conflit) await alerterConflitRattrapage(presentationId, maintenant);
    return validee;
  } catch (err) {
    if (err instanceof Annule) return false;
    throw err;
  }
}

/**
 * Annonce la validation à l'apporteur (contrat 2.8, art. 3.2) : UNE fois (`jobId` de
 * `annoncerAttribution`). Un apporteur RETIRÉ du réseau ne reçoit rien (seuls les e-mails liés à
 * l'argent lui parviennent). Ne lève pas.
 */
async function annoncerValidation(presentationId: string, apporteurId: string): Promise<void> {
  try {
    const retrait = await prisma.apporteurReseauRetrait.findFirst({
      // Plan 39-2 : une fiche remise dans le réseau (remisLe daté) n'est plus classée.
      where: { apporteurId, remisLe: null },
      select: { apporteurId: true },
    });
    if (retrait) return;
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  await annoncerAttribution(presentationId, "confirmee");
}

/**
 * Date d'émission OPPOSABLE d'un devis, pour une liste de présentations candidates (source unique de
 * la signature et du paiement). `emisAt` : la plus ancienne de la chaîne `replacesDevisId`
 * (`lireChaineDevis`) ; `chaineLisible` : faux sur un trou ou plus de 10 maillons. `inopposables` :
 * E9b, un devis émis à partir de l'ouverture d'une fenêtre de page n'est pas opposable à la déclaration reçue dans cette fenêtre (sa date est alors ignorée) ; une
 * commande signée AVANT la saisie n'est jamais couverte.
 */
async function dateEmissionOpposable(
  d: { sentAt?: Date | null; createdAt?: Date | null; replacesDevisId?: string | null },
  candidates: ReadonlyArray<{ id: string; recueAt: Date; reservation?: unknown }>,
): Promise<{ emisAt: Date | null; inopposables: Set<string>; chaineLisible: boolean }> {
  const { plusAncienne: emisAt, complete: chaineLisible } = await lireChaineDevis(d);
  const inopposables = new Set<string>();
  if (emisAt) {
    for (const c of candidates) {
      if (!c.reservation) continue;
      const f = await lireFenetrePage(c.id);
      if (f && optionsFenetre(f, c.recueAt) && emisAt.getTime() >= f.ouverteAt.getTime())
        inopposables.add(c.id);
    }
  }
  return { emisAt, inopposables, chaineLisible };
}

/** Relit la confirmation d'une présentation (lève si elle est illisible). */
async function relirePresentation(id: string) {
  const rel = await prisma.presentationEntreprise.findUnique({
    where: { id },
    select: { statut: true, confirmeeAt: true, protegeeJusquAt: true },
  });
  if (!rel) throw new Error("présentation illisible");
  return rel;
}

/** La présentation vient d'être confirmée : elle est désormais jugée comme confirmée. */
function marquerConfirmee(
  p: {
    statut?: string;
    confirmeeAt: Date | null;
    protegeeJusquAt: Date | null;
    reservation?: unknown;
  },
  rel: { statut: string; confirmeeAt: Date | null; protegeeJusquAt: Date | null },
): void {
  p.statut = rel.statut;
  p.confirmeeAt = rel.confirmeeAt;
  p.protegeeJusquAt = rel.protegeeJusquAt;
  p.reservation = null;
}

/**
 * « Société première » (art. 3.5) : la déclaration a-t-elle été reçue pendant une prise en charge
 * vivante de la Société sur son périmètre ? Évalué à la date de réception. `db` : la transaction
 * appelante (lecture dans son instantané) ; à défaut, le client global. E9b : ce que la Société a
 * enregistré après la transmission de la demande n'est pas opposable. Source unique de la signature
 * (`validerParCommande`) et du paiement (`etapeCommissions`). Ne lève pas ce que la lecture lève.
 */
async function societePremiere(
  p: { id: string; siren: string; recueAt: Date },
  db?: unknown,
): Promise<boolean> {
  const perim = (
    await lireEtablissements([p.id], db as Parameters<typeof lireEtablissements>[1])
  ).get(p.id)!;
  const fenetre = await lireFenetrePage(p.id, db as DbFenetre | undefined);
  return priseEnChargeSocieteOccupe(
    { siren: p.siren, siret: perim.siret, entreprise: perim.entreprise },
    p.recueAt,
    db as DbSociete | undefined,
    optionsFenetre(fenetre, p.recueAt),
  );
}

/**
 * L7 : date d'émission d'un devis = `sentAt ?? createdAt`, la PLUS ANCIENNE de la chaîne des devis
 * qu'il remplace (`replacesDevisId`, 10 maillons au plus). `plusAncienne` : `null` si rien n'est
 * lisible. `complete` : faux si un devis remplacé est introuvable (trou) ou si la chaîne dépasse
 * 10 maillons ; la date rendue est alors celle du plus ancien LU, pas forcément le vrai premier.
 */
async function lireChaineDevis(d: {
  sentAt?: Date | null;
  createdAt?: Date | null;
  replacesDevisId?: string | null;
}): Promise<{ plusAncienne: Date | null; complete: boolean }> {
  let plusAncienne: Date | null = null;
  let courant: typeof d | null = d;
  const vus = new Set<string>();
  for (let i = 0; i < MAILLONS_DEVIS_MAX; i++) {
    const emis = courant.sentAt ?? courant.createdAt ?? null;
    if (emis && (!plusAncienne || emis.getTime() < plusAncienne.getTime())) plusAncienne = emis;
    const suivant: string | null | undefined = courant.replacesDevisId;
    if (!suivant || vus.has(suivant)) return { plusAncienne, complete: true };
    vus.add(suivant);
    const lu: typeof d | null = await prisma.devis.findUnique({
      where: { id: suivant },
      select: { sentAt: true, createdAt: true, replacesDevisId: true },
    });
    if (!lu) return { plusAncienne, complete: false };
    courant = lu;
  }
  // Plus de 10 maillons lus et la chaîne continue.
  return { plusAncienne, complete: false };
}

/** Date de validation d'une réservation par une COMMANDE signée (sinon `null`, table absente comprise). */
async function valideeParCommandeLe(presentationId: string): Promise<Date | null> {
  try {
    const r = await prisma.presentationReservation.findUnique({
      where: { presentationId },
      select: { valideeAt: true, validationSource: true },
    });
    return r?.validationSource === "commande" ? (r.valideeAt ?? null) : null;
  } catch (err) {
    if (!tableAbsente(err)) throw err;
    return null;
  }
}

/**
 * Échéance des réservations (règle par rendez-vous) : à la fin des 60 jours, sans validation, la
 * présentation devient `terminee`. Deux écritures conditionnelles dans UNE transaction : la ligne
 * (`echueAt` et `valideeAt` vides) puis la présentation (encore `reservee`). Une validation
 * simultanée et l'échéance ne gagnent jamais toutes les deux ; rejouée, l'échéance est sans effet.
 *
 * Un rendez-vous PRIS pendant la réservation et pas encore tenu garde l'entreprise
 * (`reservationOccupe`), et une proposition de rendez-vous recevable, non écartée, suspend
 * l'échéance et alerte Williams en interne, une fois. Aucun e-mail à l'apporteur, jamais.
 * Aucune prolongation : `faitsDeLaSociete` n'est jamais lu pour une réservation.
 */
/** Taille d'une page de réservations échues ; le passage les lit TOUTES, page après page. */
const PAGE_ECHEANCES = 500;
/** Garde-fou : au plus 40 pages (20 000 réservations) par passage. */
const PAGES_ECHEANCES_MAX = 40;

type ReservationEchue = {
  presentationId: string;
  reserveeJusquAt: Date;
  rendezVousPrisAt: Date | null;
  rendezVousAt: Date | null;
  rendezVousCle: string | null;
};

/**
 * Alerte INTERNE (jamais l'apporteur) à l'approche du terme : une réservation sans rendez-vous ni
 * proposition, à `ALERTE_SANS_RDV_JOURS_AVANT_TERME` jours (ou moins) de son terme. « Saisir un
 * rendez-vous ou créer la rencontre avant le terme, sinon la réservation prend fin. » Une alerte
 * par réservation ET par terme (le `jobId` porte `reserveeJusquAt`). Un envoi qui échoue est
 * retenté au passage suivant (rien n'est mémorisé tant qu'il n'est pas parti).
 *
 * E5, dans la même étape : une proposition de rendez-vous en attente depuis plus de
 * `ALERTE_PROPOSITION_JOURS_OUVRES` jours ouvrés alerte Williams, une fois par proposition.
 */
async function etapeReservationsSansRendezVous(
  maintenant: Date,
  bilan: BilanPassageReseau,
): Promise<void> {
  const horizon = ajouterJours(maintenant, ALERTE_SANS_RDV_JOURS_AVANT_TERME);
  let curseur: { at: Date; id: string } | null = null;
  try {
    for (let page = 0; page < PAGES_ECHEANCES_MAX; page++) {
      const lignes: Array<{
        presentationId: string;
        reserveeJusquAt: Date;
        rendezVousPrisAt: Date | null;
      }> = await prisma.presentationReservation.findMany({
        where: {
          regle: { in: [...REGLES_AVEC_RENDEZ_VOUS] },
          echueAt: null,
          valideeAt: null,
          reserveeJusquAt: { gte: maintenant, lte: horizon },
          ...(curseur
            ? {
                OR: [
                  { reserveeJusquAt: { gt: curseur.at } },
                  { reserveeJusquAt: curseur.at, presentationId: { gt: curseur.id } },
                ],
              }
            : {}),
        },
        select: { presentationId: true, reserveeJusquAt: true, rendezVousPrisAt: true },
        orderBy: [{ reserveeJusquAt: "asc" }, { presentationId: "asc" }],
        take: PAGE_ECHEANCES,
      });
      if (lignes.length === 0) break;
      const presentations = await prisma.presentationEntreprise.findMany({
        where: { id: { in: lignes.map((l) => l.presentationId) }, statut: "reservee" },
        select: { id: true, denomination: true },
      });
      const parId = new Map(presentations.map((p) => [p.id, p]));
      for (const l of lignes) {
        const p = parId.get(l.presentationId);
        if (!p) continue;
        if ((await lirePropositionsOuvertes(p.id, maintenant)).length > 0) continue;
        const parti = await alerteInterne({
          jobId: `apporteur-reservation-sans-rdv-${p.id}-${l.reserveeJusquAt.toISOString()}`,
          code: "apporteur_reservation_sans_rdv",
          titre: `Réservation sans rendez-vous, terme proche : ${p.denomination}`,
          message: `La réservation de ${p.denomination} prend fin le ${dateEnClair(l.reserveeJusquAt)} et aucun rendez-vous n'est enregistré ni proposé. Saisir un rendez-vous ou créer la rencontre avant le terme, sinon la réservation prend fin. À traiter dans la console (Apporteurs › Entreprises présentées).`,
          cibleType: "PresentationEntreprise",
          cibleId: p.id,
          maintenant,
        });
        if (parti) bilan.reservationsBientotEchues += 1;
        // Point des 10 jours à l'APPORTEUR (éteint par défaut) : une seule fois, sur deux passages
        // (clé stable + `dejaEnvoye`). N'écrit rien à Williams en plus : l'alerte ci-dessus reste.
        // Pas si un rendez-vous est déjà pris (pas encore tenu) : « aucun rendez-vous » serait faux.
        if (!l.rendezVousPrisAt) await envoyerRappelDixJours(p.id, maintenant);
      }
      if (lignes.length < PAGE_ECHEANCES) break;
      const der = lignes[lignes.length - 1]!;
      curseur = { at: der.reserveeJusquAt, id: der.presentationId };
    }
  } catch (err) {
    if (!tableAbsente(err)) throw err;
    return;
  }
  await alerterPropositionsEnAttente(maintenant, bilan);
}

/** E5 : propositions de rendez-vous ni retenues ni écartées, en attente depuis plus de 5 jours ouvrés. */
async function alerterPropositionsEnAttente(
  maintenant: Date,
  bilan: BilanPassageReseau,
): Promise<void> {
  let propositions;
  try {
    propositions = await prisma.propositionRendezVousPresentation.findMany({
      // Au moins cinq jours civils : filtre large, le calcul en jours ouvrés est fait ensuite.
      where: {
        ecarteeAt: null,
        retenueAt: null,
        creeAt: { lte: ajouterJours(maintenant, -ALERTE_PROPOSITION_JOURS_OUVRES) },
      },
      select: { id: true, presentationId: true, creeAt: true },
      orderBy: [{ creeAt: "asc" }],
      take: PAGE_ECHEANCES,
    });
  } catch (err) {
    if (tableAbsente(err)) return;
    throw err;
  }
  const dues = propositions.filter(
    (pr) =>
      ajouterJoursOuvres(pr.creeAt, ALERTE_PROPOSITION_JOURS_OUVRES).getTime() <=
      maintenant.getTime(),
  );
  if (dues.length === 0) return;
  const presentations = await prisma.presentationEntreprise.findMany({
    // En cours, ou échue sans validation (rattrapage possible), jamais confirmée.
    where: {
      id: { in: [...new Set(dues.map((d) => d.presentationId))] },
      statut: { in: ["reservee", "terminee"] },
      confirmeeAt: null,
    },
    select: { id: true, denomination: true },
  });
  const parId = new Map(presentations.map((p) => [p.id, p]));
  for (const pr of dues) {
    const p = parId.get(pr.presentationId);
    if (!p) continue;
    const parti = await alerteInterne({
      jobId: `apporteur-proposition-en-attente-${pr.id}`,
      code: "apporteur_proposition_en_attente",
      titre: `Proposition de rendez-vous sans réponse : ${p.denomination}`,
      message: `Une proposition de rendez-vous pour ${p.denomination} attend depuis plus de ${ALERTE_PROPOSITION_JOURS_OUVRES} jours ouvrés (proposée le ${dateEnClair(pr.creeAt)}). Retenez-la ou écartez-la dans la console (Apporteurs › Entreprises présentées) : tant qu'elle reste ouverte, l'entreprise reste réservée.`,
      cibleType: "PresentationEntreprise",
      cibleId: p.id,
      maintenant,
    });
    if (parti) bilan.propositionsEnAttente += 1;
  }
}

/** Étape « annulations-rendez-vous » (contrat 2.8, art. 3.2) : voir `annulations-rendez-vous.ts`. */
async function etapeAnnulationsRendezVous(maintenant: Date): Promise<void> {
  await constaterAnnulations(maintenant);
  await alerterAnnulationsNonQualifiees(maintenant);
  await validerAnnulationsAxion(maintenant);
}

async function etapeReservationsEchues(maintenant: Date, bilan: BilanPassageReseau): Promise<void> {
  try {
    await echeancesDesReservations(maintenant, bilan);
  } finally {
    // Même si une page a échoué : les alertes d'échéance manquées sont rattrapées.
    try {
      await rattraperAlertesEchues(maintenant);
    } catch (err) {
      if (!tableAbsente(err)) signalerErreurReseau("alertes d'échéance des réservations", err);
    }
  }
}

async function echeancesDesReservations(
  maintenant: Date,
  bilan: BilanPassageReseau,
): Promise<void> {
  // Ordre STABLE (les plus anciennes échéances d'abord) et lecture par CURSEUR : une réservation
  // suspendue (rendez-vous à trancher) reste dans le filtre, mais ne masque jamais les suivantes.
  let curseur: { at: Date; id: string } | null = null;
  for (let page = 0; page < PAGES_ECHEANCES_MAX; page++) {
    let lignes: ReservationEchue[];
    try {
      lignes = await prisma.presentationReservation.findMany({
        where: {
          echueAt: null,
          valideeAt: null,
          reserveeJusquAt: { lt: maintenant },
          ...(curseur
            ? {
                OR: [
                  { reserveeJusquAt: { gt: curseur.at } },
                  { reserveeJusquAt: curseur.at, presentationId: { gt: curseur.id } },
                ],
              }
            : {}),
        },
        select: {
          presentationId: true,
          reserveeJusquAt: true,
          rendezVousPrisAt: true,
          rendezVousAt: true,
          rendezVousCle: true,
        },
        orderBy: [{ reserveeJusquAt: "asc" }, { presentationId: "asc" }],
        take: PAGE_ECHEANCES,
      });
    } catch (err) {
      if (tableAbsente(err)) return;
      throw err;
    }
    if (lignes.length === 0) return;
    await traiterReservationsEchues(lignes, maintenant, bilan);
    if (lignes.length < PAGE_ECHEANCES) return;
    const der = lignes[lignes.length - 1]!;
    curseur = { at: der.reserveeJusquAt, id: der.presentationId };
  }
}

async function traiterReservationsEchues(
  lignes: readonly ReservationEchue[],
  maintenant: Date,
  bilan: BilanPassageReseau,
): Promise<void> {
  const presentations = await prisma.presentationEntreprise.findMany({
    where: { id: { in: lignes.map((l) => l.presentationId) }, statut: "reservee" },
    select: { id: true, denomination: true, recueAt: true },
  });
  const parId = new Map(presentations.map((p) => [p.id, p]));
  for (const l of lignes) {
    const p = parId.get(l.presentationId);
    if (!p) continue;
    // Une erreur sur UNE ligne n'arrête plus la page (critique, point 22) : Sentry, compteur,
    // et la ligne revient au passage suivant (rien n'a été écrit pour elle).
    try {
      await traiterUneReservationEchue(l, p, maintenant, bilan);
    } catch (err) {
      bilan.erreurs += 1;
      signalerErreurReseau("passage quotidien : réservation échue (une ligne)", err);
    }
  }
}

async function traiterUneReservationEchue(
  l: ReservationEchue,
  p: { id: string; denomination: string; recueAt: Date },
  maintenant: Date,
  bilan: BilanPassageReseau,
): Promise<void> {
  // Rendez-vous pris et pas encore tenu (ligne), puis propositions non écartées : chacun garde
  // l'entreprise s'il a été PRIS pendant la réservation.
  const propositions = await lirePropositionsOuvertes(p.id, maintenant);
  const nePlusRetenir = await clesQuiNeRetiennentPlus(p.id, maintenant);
  const enAttente =
    l.rendezVousPrisAt &&
    !l.rendezVousAt &&
    !(l.rendezVousCle && nePlusRetenir.has(l.rendezVousCle))
      ? [l.rendezVousPrisAt]
      : [];
  const retient = (prisAt: Date) =>
    reservationOccupe(
      {
        recueAt: p.recueAt,
        reserveeJusquAt: l.reserveeJusquAt,
        rendezVousEnAttentePrisAt: prisAt,
      },
      maintenant,
    );
  const parProposition = propositions.some(retient);
  if (parProposition || enAttente.some(retient)) {
    bilan.echeancesSuspendues += 1;
    if (parProposition) {
      await alerteInterne({
        jobId: `apporteur-echeance-suspendue-${p.id}`,
        code: "apporteur_echeance_suspendue",
        titre: `Réservation arrivée à échéance, rendez-vous à trancher : ${p.denomination}`,
        message: `La réservation de ${p.denomination} s'est achevée le ${dateEnClair(l.reserveeJusquAt)}, mais un rendez-vous pris pendant ces 60 jours vous est proposé. Tant que vous ne l'avez ni retenu ni écarté, l'entreprise reste réservée à son apporteur. À traiter dans la console (Apporteurs › Entreprises présentées).`,
        cibleType: "PresentationEntreprise",
        cibleId: p.id,
        maintenant,
      });
    }
    return;
  }
  try {
    const echue = await prisma.$transaction(async (tx) => {
      const r = await tx.presentationReservation.updateMany({
        where: { presentationId: p.id, echueAt: null, valideeAt: null },
        data: { echueAt: maintenant },
      });
      if (r.count !== 1) return false;
      const q = await tx.presentationEntreprise.updateMany({
        where: { id: p.id, statut: "reservee" },
        data: { statut: "terminee" },
      });
      if (q.count !== 1) throw new Annule();
      return true;
    });
    if (echue) {
      bilan.reservationsEchues += 1;
      await alerterReservationEchue(p.id, p.denomination, l.reserveeJusquAt, maintenant);
      // « La réservation est terminée. Ce n'est jamais un manquement. » (éteint par défaut ; une fois).
      await envoyerFinReservation(p.id, maintenant);
    }
  } catch (err) {
    if (!(err instanceof Annule)) throw err;
  }
}

/** L3b : « la réservation a pris fin » — alerte INTERNE, une fois par présentation (jobId stable). */
async function alerterReservationEchue(
  presentationId: string,
  denomination: string,
  reserveeJusquAt: Date,
  maintenant: Date,
): Promise<boolean> {
  return alerteInterne({
    jobId: `apporteur-reservation-echue-${presentationId}`,
    code: "apporteur_reservation_echue",
    titre: `Réservation terminée : ${denomination}`,
    message: `La réservation de ${denomination} a pris fin le ${dateEnClair(reserveeJusquAt)} sans validation : la réservation a pris fin ; un rendez-vous pris avant le terme peut encore être validé (console › Apporteurs › Entreprises présentées).`,
    cibleType: "PresentationEntreprise",
    cibleId: presentationId,
    maintenant,
  });
}

/** L3b : rattrape les alertes d'échéance qui n'ont pas pu partir (lignes échues depuis moins de 7 jours). Idempotent. */
async function rattraperAlertesEchues(maintenant: Date): Promise<void> {
  const lignes = await prisma.presentationReservation.findMany({
    where: {
      regle: { in: [...REGLES_AVEC_RENDEZ_VOUS] },
      valideeAt: null,
      echueAt: { gte: ajouterJours(maintenant, -RATTRAPAGE_ALERTE_ECHUE_JOURS), lte: maintenant },
    },
    select: { presentationId: true, reserveeJusquAt: true },
    orderBy: [{ echueAt: "asc" }],
    take: PAGE_ECHEANCES,
  });
  if (lignes.length === 0) return;
  const presentations = await prisma.presentationEntreprise.findMany({
    where: {
      id: { in: lignes.map((l) => l.presentationId) },
      statut: "terminee",
      confirmeeAt: null,
    },
    select: { id: true, denomination: true },
  });
  const parId = new Map(presentations.map((p) => [p.id, p]));
  for (const l of lignes) {
    const p = parId.get(l.presentationId);
    if (p) {
      await alerterReservationEchue(p.id, p.denomination, l.reserveeJusquAt, maintenant);
      // Rattrapage de l'e-mail de fin (idempotent : clé stable + `dejaEnvoye`).
      await envoyerFinReservation(p.id, maintenant);
    }
  }
}

// (f) ─────────────────────────────────────────────────────────────────────

/**
 * Dossier non complété : un rappel à J+3, un à J+7 après l'ENVOI du lien (journal d'e-mails : le lien
 * envoyé à la main OU l'e-mail « Retenu » qui le porte),
 * puis plus rien. Un lien renvoyé repart de zéro (la clé « une fois » porte l'id de l'envoi).
 * Ni refusé, ni résilié, ni déjà signé ; une adresse morte n'est pas relancée.
 */
async function etapeRappelsDossier(maintenant: Date, bilan: BilanPassageReseau): Promise<void> {
  const candidats = await prisma.apporteurReseau.findMany({
    where: { statut: "dossier_en_cours", signeParApporteurAt: null },
    select: { id: true, prenom: true, email: true, versionLien: true, submissionId: true },
  });
  let annexesDuPassage: ReturnType<typeof annexesDeLEnvoiDuLien> | undefined;
  for (const a of candidats) {
    const envoisLien = await prisma.emailLog.findMany({
      where: {
        template: "apporteur-dossier-lien",
        entityType: "ApporteurReseau",
        entityId: a.id,
        sentAt: { not: null },
        // Les rappels portent le même gabarit : on les écarte (un jobId nul reste un envoi d'origine).
        OR: [{ jobId: null }, { NOT: { jobId: { startsWith: PREFIXE_JOB_RAPPEL_DOSSIER } } }],
      },
      orderBy: { sentAt: "desc" },
      take: 5,
      select: { id: true, sentAt: true, jobId: true, bounceType: true },
    });
    // Chemin principal : l'e-mail « Retenu » porte lui-même le lien du dossier. Il est journalisé
    // sur la candidature (`Submission`), rattachée à l'apporteur par `submissionId`.
    const envoisRetenu = a.submissionId
      ? await prisma.emailLog.findMany({
          where: {
            template: "apporteur-issue-retenu",
            entityType: "Submission",
            entityId: a.submissionId,
            sentAt: { not: null },
          },
          orderBy: { sentAt: "desc" },
          take: 5,
          select: { id: true, sentAt: true, jobId: true, bounceType: true },
        })
      : [];
    const envois = [...envoisLien, ...envoisRetenu];
    const decision = rappelDossierAEnvoyer(envois, maintenant);
    if (!decision) continue;
    const { rappel } = decision;
    const jobId = decision.jobId(a.id);
    if (await dejaEnvoye(jobId)) continue;
    const origineRappel = envois.find((e) => e.id === decision.origineId);
    const url = urlDossier(a.id, a.versionLien);
    const destinataire = decryptPii(a.email);
    if (!url || !destinataire) continue;
    // Les relances portent aussi les annexes (fiche des commissions, livret, guide de démarrage,
    // fiche Loi IA : facultatives, jamais d'erreur). Lus
    // une seule fois par passage, et seulement s'il y a au moins une relance à envoyer.
    annexesDuPassage ??= annexesDeLEnvoiDuLien();
    const annexes = await annexesDuPassage;
    const r = await envoyer({
      gabarit: "apporteur-dossier-lien",
      destinataire,
      payload: {
        contactName: decryptPii(a.prenom) ?? "",
        dossierUrl: url,
        rappel,
        // Date de fin du lien (30 jours après l'envoi d'origine) : le rappel 2 la dit.
        ...(origineRappel?.sentAt
          ? { lienValableJusquAu: jjmmParis(dernierJourDuLien(origineRappel.sentAt)) }
          : {}),
        ...annexes.payload,
      },
      entityType: "ApporteurReseau",
      entityId: a.id,
      jobId,
      ...(annexes.attachments.length > 0 ? { attachments: annexes.attachments } : {}),
    });
    if (r === "envoye") {
      bilan.rappelsDossier += 1;
      await noterDocumentsRemis(a.id, annexes.attachments, "lien_dossier", jobId);
    }
  }
}

// ── pt 10 : contrat signé, jamais contresigné ──────────────────────

/** Délai (jours ouvrés) après la signature de l'apporteur avant la relance INTERNE. */
export const A_VERIFIER_JOURS_OUVRES = 2;

/**
 * Un apporteur « à vérifier » depuis plus de 2 jours ouvrés : alerte INTERNE (pas d'e-mail à
 * l'apporteur), une fois par jour et par apporteur tant que ce n'est pas traité. Se tait sinon.
 */
async function alerterAVerifierEnRetard(maintenant: Date): Promise<number> {
  const lignes = await prisma.apporteurReseau.findMany({
    where: { statut: "a_verifier", signeParApporteurAt: { not: null, lte: maintenant } },
    select: { id: true, signeParApporteurAt: true },
    take: 200,
  });
  let n = 0;
  for (const l of lignes) {
    const signe = l.signeParApporteurAt!;
    if (maintenant.getTime() <= ajouterJoursOuvres(signe, A_VERIFIER_JOURS_OUVRES).getTime())
      continue;
    const partie = await alerteSurveillance({
      code: "apporteur_a_verifier_en_retard",
      cle: `a-verifier-${l.id}`,
      titre: "Apporteur à vérifier depuis plus de 2 jours ouvrés",
      message: `Un apporteur a signé le ${dateEnClair(signe)} et attend toujours la vérification des pièces et la contresignature (console › Apporteurs › fiche ${l.id}). Rien n'est envoyé à l'apporteur.`,
      cibleId: l.id,
      maintenant,
      niveau: "important",
    });
    if (partie) n += 1;
  }
  return n;
}
