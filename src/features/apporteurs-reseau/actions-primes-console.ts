// Challenges d'apporteurs — validation d'un clic de la console (lot J, fiche 2464).
//
// Valider une prime la transforme en une `CommissionApporteur` ordinaire (`prime_challenge`) :
// c'est de l'argent qui SORT vers l'apporteur, donc le rôle le plus élevé seul (`valider_prime`),
// et chaque condition est relue AU CLIC : la prime est encore `a_valider`, le recompte du constat
// tient toujours le seuil, le contrat était en cours au jour que dit le règlement (commande, sinon
// atteinte du seuil), sa version en vigueur prévoit les primes OU le règlement les doit sans avenant
// (alors sans autofacture : la personne établit sa facture), l'entreprise est active au registre (sans
// cache ; fermée, seulement si le texte la paie) et aucune commission retenue n'est en litige. La validation et la création de
// la commission sont écrites dans UNE transaction, sous verrou : deux clics ne créent qu'une
// commission. L'autofacture part au passage horaire suivant, le relevé mensuel la reprend (H).
//
// Seule la demande de pièces de vigilance peut partir d'ici, APRÈS la transaction réussie, quand le
// seuil de vigilance est franchi : c'est ce que font les autres créations de commission. Chaque geste
// est tracé au journal d'audit, sans jamais bloquer le geste.

"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import type { ChallengeApporteur, Prisma } from "../../../prisma/generated/client";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { acceptationSuffisante } from "./acceptation-reglement";
import { lireEntrepriseParSiren, lireRegistre } from "./annuaire";
import { jourParis } from "./autofacture-donnees";
import { annulerCommission } from "./ajustement";
import { prevenirAjustement, prevenirRetenue } from "./avoir-client";
import { afficheDepuisBase } from "./challenge-affiche-cartes";
import {
  gardePrimeComprise,
  MESSAGE_PRIME_COMPRISE_ILLISIBLE,
  MESSAGE_PRIME_COMPRISE_MANQUANTE,
  verifierAmelioration,
  type DemandeAmelioration,
} from "./challenge-avenant";
import { alerteInterne } from "./alerte-interne";
import { creationCarteOuverte, naitAuFranchissement } from "./challenge-carte-annee";
import { periodeDeLaPersonne } from "./challenge-periode-personne";
import {
  lireNiveauxDeLaPersonne,
  phrasesPrimeCompriseValides,
  primeCompriseChangee,
  type NiveauxLus,
} from "./challenge-prime-comprise";
import {
  constaterChallengesAvecEtat,
  journeesTenuesAilleurs,
  leverGelPrime,
  niveauxPubliesIntacts,
  recompterPrime,
  verrouDesVentes,
} from "./challenge-constat";
import {
  constaterPresentations,
  controlerPresentation,
  lireIndicateurDuJalon,
  presentationEncoreDue,
  type CodePresentation,
  type ControlePresentation,
} from "./challenge-cooptation";
import {
  controlerComptage,
  controlerJournees,
  controlerRapports,
  etatDesJournees,
  lienAvecUnClient,
  premierRefus,
} from "./challenge-controle-comptage";
import {
  attenteApresRapport,
  challengeConstatable,
  jourParisDe,
  estPrimeRetablie,
  fenetreDeLaPrime,
  periodesSeChevauchent,
  empreinteChallenge,
  type CritereChallenge,
  type Fenetre,
  type ProduitChallenge,
  MARQUE_PRIME_RETABLIE,
  PREFIXE_MOTIF_NIVEAU_A_VERIFIER,
  PREFIXE_MOTIF_PRIME_A_REPRENDRE,
  PREFIXE_MOTIF_REPRISE_ABANDONNEE,
  PREFIXES_GEL_RECOMPTE,
  seuilAtteint,
} from "./challenge-regles";
import { alertePlafondAnnuel, lireReglagesChallenges } from "./challenge-reglages";
import { PrixMinimumNonRegle } from "./challenge-reglages-defaut";
import { sousVerrouPrime, verrouillerFacturesDesPreuves } from "./challenge-verrou";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { retenir } from "./manquement";
import { retirerFactureRecue } from "./facture-recue-lecture";
import { estFactureRecue, MESSAGE_PRIME_PAYEE_SUR_FACTURE } from "./facture-recue-regles";
import {
  accordActif,
  accordRetirePourLaPiece,
  MESSAGE_ACCORD_RETIRE,
} from "./accord-facture-prime";
import { annoncerPrimeValidee } from "./prime-validee-annonce";
import { MESSAGE_REGISTRE_PRIME } from "./message-registre-prime";
import { enregistrerReprise, PREFIXE_PALIER_REPRISE } from "./resiliation";
import { demanderVigilance, statutApresVigilance } from "./commissions";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { challengesPrimesActifs } from "./interrupteur-challenges-primes";
import { preuveEcarteeSousVerrou } from "./origine-vente";
import {
  contratCourait,
  jourAtteint,
  journeesPretes,
  lirePaliers,
  niveauDe,
  palierDu,
  paliersCouverts,
  rattraperPaliers,
  type Palier,
} from "./challenge-paliers";
import {
  ACTIVITE_PRIME_CHALLENGE,
  aDesVersements,
  commissionsDeLaPrime,
  dejaEngageCents,
  MOTIF_COMPLEMENT_RETIRE,
  MOTIF_EFFACEMENT_RGPD,
  PREFIXE_PALIER_CHALLENGE,
  rangerVersementsAnnules,
  retirerComplements,
  STATUTS_COMMISSION_ETEINTE,
  suivreEtatDesVersements,
} from "./prime-challenge";
import {
  MESSAGE_CHALLENGE_FERME,
  MESSAGE_CONTRAT_ILLISIBLE,
  MOTIF_FACTURE_APPORTEUR,
  reglementPaieEntrepriseFermee,
  reglementRegardeLaCommande,
} from "./contrat-primes-reglement";
import {
  CONTRAT_DEJA_REGARDE,
  contratEnCoursAuJour,
  preuvesSousContrat,
  recompteDeLaPrimeValidee,
  recompteSousContrat,
} from "./prime-contrat-commande";
import { voiesDesPrimes } from "./primes-contrat-en-vigueur";
import { versionContratSignee } from "./regles";
import { siretDe } from "./siret-apporteur";
import { preuvesNonEncaissees } from "./encaissement-des-primes";
import { erreurNeutre } from "./nom-erreur-neutre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGE_DEJA_DECIDEE = "prime déjà décidée (double clic)";

export type CodeErreurPrime =
  | "eteint"
  | "session"
  | "role"
  | "inconnu"
  | "deja_decidee"
  | "contrat"
  | "contrat_primes"
  | "contrat_illisible"
  | "avenant_refuse"
  | "registre"
  | "sous_seuil"
  | "compte_baisse"
  | "niveaux_modifies"
  | "litige"
  | "challenge_annule"
  | "source"
  | "constat_source"
  | "constat_technique"
  | "constat_prix_minimum"
  | "constat_paliers"
  | "prix_minimum"
  | "reglement_non_accepte"
  | "motif"
  | "compte_remonte"
  | "reprise_periode_ouverte"
  | "reprise_impossible"
  | "commission_non_gardable"
  | "rapport_non_date"
  | "attente_rapport"
  | "demande_en_cours"
  | "lien_client"
  | "origine_non_controlee"
  | "prime_acquise"
  | "pas_versee"
  | "rien_a_ramener"
  | "lot_commande"
  | "pieces"
  | "pieces_manquantes"
  | "amelioration"
  | CodePresentation
  | "piece_existante"
  | "montant_invalide"
  | "hausse_validee"
  | "montant_identique"
  | "montant_corrige"
  | "facture_inconnue"
  | "aucune_decision"
  | "decision_sans_constat"
  | "decision_identique"
  | "somme_changee"
  | "aucune_correction"
  | "correction_sans_constat"
  | "montant_change"
  | "montant_plus_haut"
  | "paliers_eteints"
  | "encaissement"
  | "prime_comprise_en_attente"
  | "prime_comprise_illisible"
  | "technique";

/** `verseCents` et `attendCents` : la somme écrite est plus basse que celle affichée. */
export type ResultatPrime =
  | {
      ok: true;
      factureRetiree?: true;
      verseCents?: number;
      attendCents?: number;
      plafondDepasse?: true;
      /** Lecture seule : le niveau vérifiable aujourd'hui (challenge à niveaux seulement). */
      verifiableHtCents?: number;
    }
  | { ok: false; code: CodeErreurPrime; message: string };

const MESSAGES: Record<CodeErreurPrime, string> = {
  eteint: "La validation des primes est éteinte.",
  session: "Session expirée : reconnectez-vous.",
  role: "Seul un super administrateur peut valider ou refuser une prime.",
  inconnu: "Prime introuvable.",
  deja_decidee: "Cette prime a déjà été décidée.",
  contrat:
    "Pas assez de Journées pendant le contrat (jour de la commande ou du seuil, selon le règlement) : validation impossible.",
  contrat_primes:
    "Mandat non accepté : le contrat en vigueur ne prévoit pas encore cette prime. Elle reste « à valider » ; elle se valide dès que l'avenant qui la prévoit est accepté et enregistré.",
  contrat_illisible: MESSAGE_CONTRAT_ILLISIBLE,
  avenant_refuse: MESSAGE_CHALLENGE_FERME,
  registre: MESSAGE_REGISTRE_PRIME,
  sous_seuil: "Le recompte est repassé sous le seuil : la prime n'est plus due.",
  compte_baisse:
    "Le compte a baissé pendant la validation (encaissement rejeté) : rien n'a été versé. Relancez le constat, puis validez de nouveau si la prime reste due.",
  niveaux_modifies:
    "Les niveaux ou le règlement de ce challenge ne sont plus ceux de la publication : validation impossible. Rien n'a été modifié.",
  litige: "Une commission retenue est en litige : validation impossible.",
  challenge_annule: "Ce challenge a été archivé avant de commencer : aucune prime n'est due.",
  source: "Le recompte est indisponible (source manquante) : validation impossible.",
  constat_source:
    "Le constat n'a pas pu être relancé : une source de données est indisponible. Aucune prime n'a été modifiée. Réessayez plus tard.",
  constat_technique: "Le constat n'a pas pu être relancé. Réessayez plus tard.",
  constat_prix_minimum:
    "Le prix minimum demandé par le règlement n'est pas réglé sur le serveur, ou diffère du montant écrit. Aucune prime n'a été créée ni recalculée. Une prime dont les commandes ont été remboursées peut être passée à reprendre.",
  constat_paliers:
    "Les niveaux de ce challenge ne se lisent pas. Aucune prime n'a été créée ni recalculée. Une prime dont les commandes ont été remboursées peut être passée à reprendre.",
  prix_minimum:
    "Le prix minimum demandé par le règlement n'est pas réglé sur le serveur, ou diffère du montant écrit. Rien n'a été modifié.",
  reglement_non_accepte:
    "Le règlement demande à être accepté avant le versement, et cette personne ne l'a pas encore accepté (page « Challenge » de son espace).",
  motif: "Indiquez un motif de 3 à 300 caractères.",
  compte_remonte: "Le compte a remonté : la prime est de nouveau due.",
  reprise_periode_ouverte:
    "La période de cette prime court encore : le compte peut remonter. La somme reste suspendue ; confirmez la reprise une fois la période et ses paiements terminés.",
  reprise_impossible: "La reprise n'a pas pu être enregistrée.",
  commission_non_gardable:
    "La commission de cette prime n'est plus gardable (annulée, retenue ou déjà reprise) : confirmez la reprise pour terminer la prime.",
  rapport_non_date:
    "Il manque un rapport daté pour une Journée comptée : dossier de garantie absent, non daté, ou non rattaché à la commande. Vérifiez les dossiers du client et indiquez le devis.",
  attente_rapport:
    "Trop tôt : la prime attend le nombre de jours écrit au règlement, après la remise du rapport de chaque Journée comptée.",
  demande_en_cours:
    "Un client a demandé un remboursement et attend la réponse : la prime attend aussi.",
  lien_client:
    "Une entreprise cliente partage une adresse ou un domaine d'e-mail avec l'apporteur. Vérifiez : SIREN différents, dirigeants différents, commande non passée par l'apporteur. Écrivez ce que vous avez vérifié, puis validez ; si le lien est réel, refusez la prime.",
  origine_non_controlee:
    "Cochez la case : l'origine de chaque Journée doit être contrôlée à la main avant de valider.",
  prime_acquise:
    "Le virement de cette prime est fait : elle est acquise. Dans l'outil, seule une fraude la fait reprendre. Erreur de calcul ou double versement : à traiter avec la direction.",
  pas_versee: "La reprise pour fraude ne concerne qu'une prime dont le virement est fait.",
  rien_a_ramener: "Aucune ligne de cette prime n'attend d'être ramenée au niveau atteint.",
  lot_commande: "Un lot est commandé : annulez d'abord la commande.",
  pieces:
    "Chaque numéro de facture doit être celui d'une vente de cette personne, payée en entier, qui compte et qu'aucune autre prime du même niveau ne tient.",
  pieces_manquantes:
    "Avec ses autres ventes de la période, cette personne atteint un niveau plus haut : ajoutez les factures manquantes, ou laissez le constat créer la prime.",
  amelioration:
    "Seule une amélioration est permise : rien ne baisse, rien ne se retire, et une marche déjà versée ne change pas (ajoutez une marche de plus).",
  piece_existante:
    "Une pièce ou un virement existe pour cette prime (autofacture, facture de la personne, virement) : elle ne se corrige plus ici.",
  montant_invalide: "Indiquez un montant en euros, supérieur à 0, et un motif de la liste.",
  hausse_validee:
    "Cette prime est validée : son montant ne peut que baisser ici. Après une correction, « Retirer la correction » revient au montant du niveau validé ; au-delà, un complément est proposé, avec ses contrôles.",
  montant_identique: "La prime porte déjà ce montant.",
  montant_corrige:
    "Le montant de cette prime a été corrigé à la main : aucun complément ne se valide. Refusez-le.",
  facture_inconnue: "Aucune facture de ce numéro pour cet apporteur.",
  aucune_decision: "Aucune décision à la main à retirer pour cette facture.",
  decision_sans_constat:
    "La décision est enregistrée, mais le constat n'a pas pu tourner : relancez-le plus tard.",
  decision_identique: "Cette décision est déjà enregistrée pour cette facture.",
  somme_changee:
    "Une correction ou une décision sur une Journée vient d'être enregistrée : rechargez la page, vérifiez la somme, puis validez.",
  aucune_correction: "Le montant de cette prime n'a pas été corrigé.",
  correction_sans_constat:
    "La correction est retirée, mais le constat n'a pas pu tourner : relancez-le plus tard.",
  technique: "Validation impossible. Réessayez.",
  montant_change:
    "Le montant de cette prime a changé depuis l'affichage : rien n'a été écrit. Rechargez la page, vérifiez la somme, puis validez.",
  prime_comprise_en_attente:
    "Une vente de ce mois attend encore son paiement : ce niveau se valide plus tard. Les autres niveaux restent possibles.",
  prime_comprise_illisible:
    "Le règlement dit que des niveaux comprennent la prime d'un challenge du mois, mais elle ne se lit pas : ce niveau ne se verse pas tant que ce n'est pas corrigé.",
  montant_plus_haut:
    "Cette personne atteint aujourd'hui une somme plus haute que celle affichée : rien n'a été écrit. Relancez le constat ou attendez son prochain passage, rechargez la page, puis validez.",
  paliers_eteints:
    "Ce challenge a des niveaux et les niveaux sont éteints sur le serveur : rien n'est validé. Faites-les rallumer.",
  encaissement:
    "L'encaissement d'une vente qui fonde cette prime n'est pas enregistré, ou a été rejeté : la prime attend. Enregistrez l'encaissement, puis validez.",
  presentation_coupee:
    "La présentation ne tient plus (lien coupé, personne présentée par elle-même, effacement ou dossier d'essai) : aucune prime de présentation n'est due.",
  presentation_a_verifier:
    "Une demande d'effacement a coupé la présentation : la prime de la personne présentée reste à vérifier. Rien n'est versé ni refusé.",
  plafond_presentes:
    "Le plafond de personnes présentées est atteint : la prime de qui a présenté n'est pas validable. Celle de la personne présentée l'est.",
  avenant_hors_delai:
    "L'avenant qui prévoit ces primes a été accepté après le dernier jour du challenge : la prime de présentation n'est pas validable.",
  avenant_sans_date:
    "La date d'acceptation de l'avenant qui prévoit ces primes manque : vérifiez l'avenant des deux personnes avant de valider.",
};

const refus = (code: CodeErreurPrime): { ok: false; code: CodeErreurPrime; message: string } => ({
  ok: false,
  code,
  message: MESSAGES[code],
});

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v : "";
}

const liste = () => adminPath("fr", "apporteurs/challenges");
const primesListe = (challengeId: string) =>
  UUID.test(challengeId) ? adminPath("fr", `apporteurs/challenges/${challengeId}/primes`) : liste();

type Session = { ok: true; adminId: string } | { ok: false; code: CodeErreurPrime };

async function sessionPrime(): Promise<Session> {
  if (!challengesConsoleActifs() || !challengesPrimesActifs()) return { ok: false, code: "eteint" };
  const session = await auth();
  if (!session?.user?.id) return { ok: false, code: "session" };
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "valider_prime")) return { ok: false, code: "role" };
  return { ok: true, adminId: session.user.id };
}

/**
 * Le complément d'une prime validée qui attend une décision (le plus haut), sinon `null`. `vise` : celui
 * que l'écran a montré ; `null` quand il n'en montrait aucun (une page ouverte avant le constat ne décide
 * jamais d'un complément que personne n'a vu).
 */
async function complementEnAttente(
  primeId: string,
  vise: string | null | undefined,
): Promise<{ id: string; palierRang: number } | null> {
  const l = await prisma.challengePrimeVersement.findMany({
    where: { primeId, statut: "a_valider" },
    orderBy: { palierRang: "desc" },
    select: { id: true, palierRang: true },
  });
  const v = l[0] ?? null;
  return v && (vise === undefined || v.id === vise) ? v : null;
}

/** Une collision de sérialisation ou d'unicité signifie qu'un autre clic a déjà décidé. */
function estDejaDecidee(err: unknown): boolean {
  if (err instanceof Error && err.message === MESSAGE_DEJA_DECIDEE) return true;
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  return code === "P2002" || code === "P2034";
}

async function tracer(
  action: string,
  id: string,
  adminId: string,
  changes: Record<string, unknown>,
  targetType: "challenge_prime" | "challenge_lot" = "challenge_prime",
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action,
        targetType,
        targetId: id,
        changes: changes as object,
      },
    });
  } catch (err) {
    // La trace ne doit jamais faire échouer le geste, mais son échec doit être visible.
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-audit" },
    });
  }
}

/** Les pièces d'une prime créée à la main : les numéros de facture écrits sur elle. */
function piecesDe(prime: { creeePar?: string | null; preuves: unknown }): readonly string[] | null {
  if (!prime.creeePar) return null;
  return (Array.isArray(prime.preuves) ? prime.preuves : []).map((p) =>
    String((p as { numero?: unknown }).numero),
  );
}

/** Ce que le recompte doit savoir de la prime : sa fenêtre enregistrée, ou ses pièces. */
function propreALaPrime(
  prime: Parameters<typeof fenetreDeLaPrime>[0] & Parameters<typeof piecesDe>[0],
) {
  const pieces = piecesDe(prime);
  return { fenetreEnregistree: fenetreDeLaPrime(prime), ...(pieces ? { pieces } : {}) };
}

/** Les niveaux d'UNE personne, lus au clic (les mêmes qu'au constat). */
function niveauxAuClic(
  challenge: Pick<
    ChallengeApporteur,
    "id" | "version" | "niveau" | "seuil" | "primeHtCents" | "reglement"
  >,
  publies: readonly Palier[],
  apporteurId: string,
  prime: { id: string; palierRang?: number | null } | null,
  nbJournees: number,
): Promise<NiveauxLus> {
  return lireNiveauxDeLaPersonne({
    challenge,
    publies,
    apporteurId,
    prime,
    nbJournees,
    maintenant: new Date(),
    recompter: recompterPrime,
  });
}

/** Pourquoi un niveau visé ne se verse pas aujourd'hui : une vente attendue, ou une règle illisible. */
const refusComprise = (n: NiveauxLus | null) =>
  refus(
    n?.comprise.etat === "illisible" ? "prime_comprise_illisible" : "prime_comprise_en_attente",
  );

/**
 * La prime du mois a-t-elle changé depuis le calcul ? SOUS le verrou de la prime puis celui des ventes : les
 * gestes sur l'autre prime prennent aussi le second.
 */
async function primeCompriseDeplacee(
  avant: NiveauxLus | null,
  relire: () => Promise<NiveauxLus>,
): Promise<boolean> {
  if (!avant || avant.comprise.etat === "sans_objet") return false;
  return primeCompriseChangee(avant.comprise, (await relire()).comprise);
}

/** Empreinte des Journées tenues par les autres primes : elle doit être la même à l'écriture. */
const enTexte = (m: ReadonlyMap<string, number>) => JSON.stringify([...m].sort());

/** La facture qui porte la commission (la dernière d'une commande en plusieurs factures). */
const factureCle = (p: { factureId: string; factureCleId?: string }) =>
  p.factureCleId ?? p.factureId;

/** Parmi ces Journées, les factures dont la commission est retenue par un litige. */
async function facturesContestees(
  apporteurId: string,
  preuves: ReadonlyArray<{ factureId: string; factureCleId?: string }>,
): Promise<Set<string>> {
  const litiges = await prisma.commissionApporteur.findMany({
    where: {
      apporteurId,
      parrainage: false,
      factureId: { in: [...new Set(preuves.map(factureCle))] },
      litigeDepuis: { not: null },
    },
    select: { id: true, factureId: true },
  });
  return new Set(litiges.map((l) => l.factureId));
}

type LigneVersement = {
  id: string;
  statut: string;
  motif: string | null;
  decideePar: string | null;
};
/** Une ligne qui peut encore être versée : en attente, ou retirée par le constat seul (baisse comprise). */
const versementLibre = (v: LigneVersement): boolean =>
  v.statut === "a_valider" ||
  (v.motif === MOTIF_COMPLEMENT_RETIRE &&
    (v.statut === "reprise" || (v.statut === "refusee" && v.decideePar === null)));

/** Les paliers qu'un clic sur ce complément peut verser : lui, ou un plus bas pas encore payé ni refusé. */
async function paliersOuverts(
  prime: { id: string; commissionId: string | null; palierRang?: number | null },
  complement: { palierRang: number },
  paliers: readonly Palier[],
): Promise<Palier[]> {
  const lignes = await prisma.challengePrimeVersement.findMany({ where: { primeId: prime.id } });
  const pris = new Set(lignes.filter((v) => !versementLibre(v)).map((v) => v.palierRang));
  const engage = await dejaEngageCents(prisma, prime);
  return paliers.filter(
    (p) => p.marche <= complement.palierRang && !pris.has(p.marche) && p.montantHtCents > engage,
  );
}

/**
 * Valide une prime `a_valider` (ou le complément d'une prime validée) : recompte, contrat, contrôle,
 * registre, litige, puis écrit l'état et la commission `prime_challenge` sous le verrou de la prime (un
 * seul clic ne peut créer qu'une commission).
 */
export async function validerPrime(
  id: string,
  origineControlee = false,
  lienVerifie = "",
  complementVise?: string | null,
  /** La somme affichée à côté du bouton (toujours transmise par les formulaires). */
  montantVu?: number,
  /** Mêmes contrôles, sans rien écrire : rend seulement ce qui est vérifiable aujourd'hui. */
  lectureSeule = false,
): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!UUID.test(id)) return refus("inconnu");
  // L'outil ne sait pas encore d'où vient chaque vente : une personne l'atteste.
  if (!origineControlee) return refus("origine_non_controlee");

  try {
    const prime = await prisma.challengePrime.findUnique({ where: { id } });
    if (!prime) return refus("inconnu");
    // Avec des paliers, une prime validée peut attendre un COMPLÉMENT : c'est lui qu'on valide.
    const paliersActifs = challengesPaliersActifs();
    const complement =
      paliersActifs && prime.statut === "validee"
        ? await complementEnAttente(id, complementVise)
        : null;
    if (prime.statut !== "a_valider" && !complement) return refus("deja_decidee");
    // Montant fixé à la main (lot 5-D12) : c'est lui qu'on paie, et aucun complément ne s'y ajoute.
    const corrige = prime.montantCorrigeHtCents ?? null;
    if (complement && corrige !== null) return refus("montant_corrige");
    // Relues sous verrou : une décision posée pendant ce clic le fait recommencer.
    const decisionsVues = paliersActifs
      ? await empreinteDecisions(prisma, prime.challengeId, prime.apporteurId)
      : "";

    const challenge = await prisma.challengeApporteur.findUnique({
      where: { id: prime.challengeId },
    });
    if (!challenge) return refus("inconnu");
    // Archivé APRÈS son premier jour : les droits nés restent dus. Archivé avant : rien n'est dû.
    if (
      !challengeConstatable({
        debutLe: challenge.debutLe.toISOString().slice(0, 10),
        finLe: challenge.finLe.toISOString().slice(0, 10),
        statut: challenge.statut,
        archiveJour: challenge.archiveAt ? jourParisDe(challenge.archiveAt) : null,
      })
    )
      return refus(challenge.statut === "archive" ? "challenge_annule" : "inconnu");

    const apporteur = await prisma.apporteurReseau.findUnique({
      where: { id: prime.apporteurId },
      select: {
        id: true,
        siren: true,
        signatureApporteur: true,
        signeParSocieteAt: true,
        resilieAt: true,
      },
    });
    if (!apporteur) return refus("inconnu");

    // Prime de présentation : les Journées comptées sont celles de la personne PRÉSENTÉE, et ce sont
    // ses contrôles à elle (lot 5-F3). Sans niveaux ni complément.
    // Niveaux éteints : le calcul ne sait plus compter un challenge à niveaux (ventes et décisions ignorées).
    if (
      !paliersActifs &&
      !prime.presenteId &&
      (challenge.niveau ?? null) !== null &&
      challenge.niveau !== "cooptation"
    )
      return refus("paliers_eteints");

    // Une présentation ne se compte pas par niveaux, et son refus écrit un motif.
    if (lectureSeule && prime.presenteId) return { ok: true };
    let presentation: Extract<ControlePresentation, { ok: true }> | null = null;
    if (prime.presenteId) {
      const c = await controlerPresentation(
        { ...prime, presenteId: prime.presenteId },
        challenge,
        new Date(),
        lireIndicateurDuJalon,
      );
      if (!c.ok) {
        await prisma.challengePrime.updateMany({
          where: { id, statut: "a_valider" },
          data: {
            motif: motifGardantLaMarque(prime.motif, `[contrôle] ${c.code} : ${MESSAGES[c.code]}`),
          },
        });
        await tracer("challenge_prime.validation_refusee", id, s.adminId, { controle: c.code });
        return refus(c.code);
      }
      presentation = c;
    }

    let paliers: readonly Palier[] | null = null;
    if (paliersActifs && !presentation) {
      paliers =
        (
          await lirePaliers([
            {
              id: challenge.id,
              version: challenge.version ?? null,
              niveau: challenge.niveau ?? null,
              seuil: challenge.seuil,
              primeHtCents: challenge.primeHtCents,
            },
          ])
        ).get(challenge.id) ?? null;
      if (!paliers) return refus("source");
      // Mêmes conditions que le constat. D'avant les niveaux, à un seul seuil : rien n'est vérifié.
      const aNiveaux = challenge.version != null || challenge.niveau != null || paliers.length > 1;
      if (aNiveaux && !niveauxPubliesIntacts(challenge, paliers)) return refus("niveaux_modifies");
    }
    const seuil = paliers ? paliers[0]!.seuil : challenge.seuil;

    const tenues = paliersActifs
      ? enTexte(await journeesTenuesAilleurs(prisma, challenge, prime.apporteurId))
      : null;
    // Recompte par la même source que le constat : le seuil doit toujours être atteint.
    const recompter = () =>
      recompterPrime(
        { ...challenge, seuil, ...propreALaPrime(prime) },
        prime.apporteurId,
        estPrimeRetablie(prime.motif),
      );
    let recompte = presentation ?? (await recompter());
    const auClic = recompte;
    if (!seuilAtteint(recompte.nbJournees, seuil) || recompte.atteintLe === null)
      return refus("sous_seuil");

    // La version EN VIGUEUR au clic (avenants enregistrés compris) prévoit les primes, ou le règlement
    // les doit sans avenant. Illisible = refus. La prime reste « à valider ».
    const voies = await voiesDesPrimes(
      [{ id: prime.apporteurId, signatureApporteur: apporteur.signatureApporteur }],
      challenge,
      new Date(),
    );
    if (voies === null) return refus("technique");
    const voie = voies.get(prime.apporteurId);
    if (voie === "ferme") return refus("avenant_refuse");
    const couvert = voie === "autofacture";

    // Le contrat, au jour que dit le règlement : la COMMANDE de chaque Journée, sinon le jour d'atteinte
    // du RECOMPTE (règle d'origine). Le contrat qui prévoit les primes garde aussi celles dont les
    // commandes ont été signées avant sa fin.
    const parCommande = reglementRegardeLaCommande(challenge.reglement);
    // Journées hors contrat sorties du compte AVANT les niveaux : aucun autre jour n'est à regarder.
    let contrat: Parameters<typeof journeesPretes>[1] = apporteur;
    // Présentation : contrats des deux personnes déjà regardés, Journée par Journée.
    if (presentation) contrat = CONTRAT_DEJA_REGARDE;
    else if (parCommande || !contratEnCoursAuJour(apporteur, recompte.atteintLe!)) {
      if (!parCommande && !couvert) return refus("contrat");
      recompte = await recompteSousContrat(recompte, apporteur, seuil);
      if (recompte.atteintLe === null) return refus("contrat");
      contrat = CONTRAT_DEJA_REGARDE;
    }
    // Le contrat se vérifie au jour d'atteinte du RECOMPTE (celui du clic), pas au jour enregistré.
    const preuves = recompte.preuves;
    // Les niveaux de CETTE personne : la prime d'un mois peut être comprise dans certains.
    const lireSesNiveaux =
      paliers && !presentation
        ? () => niveauxAuClic(challenge, paliers, prime.apporteurId, prime, auClic.nbJournees)
        : null;
    const personne = lireSesNiveaux ? await lireSesNiveaux() : null;
    const aVerser = personne?.pourVerser ?? paliers;
    if (
      personne &&
      (personne.interdit(complement?.palierRang ?? prime.palierRang) || !aVerser?.length)
    )
      return refusComprise(personne);
    // Avec des paliers : ceux franchis pendant que le contrat courait, et pas encore décidés.
    let candidats: Array<{ palier: Palier; atteintLe: string }> = [];
    if (aVerser) {
      const possibles = complement
        ? await paliersOuverts(prime, complement, aVerser)
        : [...aVerser];
      if (possibles.length === 0) return refus("deja_decidee");
      if (!possibles.some((p) => jourAtteint(preuves, p.seuil) !== null))
        return refus("sous_seuil");
      candidats = paliersCouverts(possibles, preuves, contrat);
      if (candidats.length === 0) return refus("contrat");
    } else if (!contratCourait(contrat, recompte.atteintLe)) return refus("contrat");

    // Contrôle de comptage (CH-38) : seulement les conditions écrites au règlement. Un challenge à niveaux
    // se contrôle NIVEAU PAR NIVEAU : il paie le plus haut que ses Journées vérifiées atteignent, sans
    // attendre les autres. Un challenge d'avant les niveaux garde sa règle : toutes ses Journées.
    const parNiveau =
      paliers !== null &&
      (paliers.length > 1 || challenge.niveau != null || challenge.version != null);
    const jourDuClic = jourParisDe(new Date());
    const comptage = {
      reglement: challenge.reglement,
      apporteurId: prime.apporteurId,
      preuves: preuves,
      aujourdhui: jourDuClic,
    };
    // La prime attend comme la commission de la même vente ; une vente en trop ne retient rien.
    const nonEncaissees =
      process.env.APPORTEUR_ENCAISSEMENT_REJETE_ENABLED === "true"
        ? await preuvesNonEncaissees(preuves)
        : new Set<number>();
    let retenu = candidats.at(-1) ?? null;
    let controle: CodeErreurPrime | null;
    if (presentation) controle = presentation.lienClient ? "lien_client" : null;
    else if (parNiveau) {
      const contestees = await facturesContestees(prime.apporteurId, recompte.preuves);
      // Journée par Journée : dans une commande étalée, celles qui sont vérifiées n'attendent pas les autres.
      const codes = (await controlerJournees(comptage)).map((journees, i) =>
        journees.map((code): CodeErreurPrime | null =>
          contestees.has(factureCle(preuves[i]!))
            ? "litige"
            : nonEncaissees.has(i)
              ? "encaissement"
              : leveParUnePersonne(preuves[i]!, code),
        ),
      );
      const nbPretes = (i: number) => codes[i]!.filter((c) => c === null).length;
      const pretes = journeesPretes(preuves, contrat, (_, i) => nbPretes(i));
      retenu = candidats.filter((c) => pretes >= c.palier.seuil).at(-1) ?? null;
      controle = retenu
        ? (await lienAvecUnClient({
            ...comptage,
            preuves: preuves.filter((_, i) => nbPretes(i) > 0),
          }))
          ? "lien_client"
          : null
        : (premierRefus(codes.flat()) ?? "contrat");
    } else if (preuves.some((p) => p.forcee)) {
      // Comptées à la main : leur rapport n'est plus exigé, tout le reste l'est.
      const codes = (await controlerRapports(comptage)).map((code, i) =>
        leveParUnePersonne(preuves[i]!, code),
      );
      controle = premierRefus(codes) ?? ((await lienAvecUnClient(comptage)) ? "lien_client" : null);
    } else controle = await controlerComptage(comptage);
    if (lectureSeule)
      return parNiveau && corrige === null && !complement
        ? { ok: true, verifiableHtCents: retenu?.palier.montantHtCents ?? 0 }
        : { ok: true };
    // Adresse ou domaine en commun : un INDICE, jamais une preuve. Le super administrateur a vérifié et dit
    // quoi. Aucun autre refus ne se passe outre.
    const motifLien = controle === "lien_client" ? motifValide(lienVerifie) : null;
    // Un refus du contrôle laisse son motif sur la prime (ou le complément) et une trace au journal.
    const refuserAuControle = async (code: CodeErreurPrime) => {
      // La marque « rétablie » survit au motif du contrôle.
      const marque = estPrimeRetablie(prime.motif) ? ` ${MARQUE_PRIME_RETABLIE}` : "";
      const motif = `${`[contrôle] ${code} : ${MESSAGES[code]}`.slice(0, 300 - marque.length)}${marque}`;
      if (complement)
        await prisma.challengePrimeVersement.updateMany({
          where: { id: complement.id, statut: "a_valider" },
          data: { motif },
        });
      else
        await prisma.challengePrime.updateMany({
          where: { id, statut: "a_valider" },
          data: { motif },
        });
      await tracer("challenge_prime.validation_refusee", id, s.adminId, {
        controle: code,
        ...(motifLien ? { lienClientVerifie: motifLien } : {}),
        ...(complement ? { complement: true, palierRang: complement.palierRang } : {}),
      });
      return refus(code);
    };
    if (controle && !motifLien) return refuserAuControle(controle);
    // Jalon des présentations pas au vert : le motif reste écrit sur la prime, affiché à la console.
    const jalon = presentation?.jalon ?? null;
    const motifJalon = jalon ? `[jalon] ${jalon.etat} : ${jalon.motif}` : null;
    const palier = retenu?.palier ?? null;
    const atteintLeRecompte = new Date(`${retenu?.atteintLe ?? recompte.atteintLe}T00:00:00.000Z`);

    // La commission garde la version SIGNÉE, comme les autres commissions.
    const versionContrat = versionContratSignee(apporteur.signatureApporteur);
    if (!voie) return refus(versionContrat === null ? "contrat_illisible" : "contrat_primes");
    if (
      !parNiveau &&
      nonEncaissees.size > 0 &&
      preuves.reduce((n, p, i) => (nonEncaissees.has(i) ? n : n + p.journees), 0) < seuil
    )
      return refuserAuControle("encaissement");
    // Vaut aussi pour un complément. Rien n'est lu si le règlement publié ne demande pas d'accord.
    if (!(await acceptationSuffisante(challenge, prime.apporteurId)))
      return refuserAuControle("reglement_non_accepte");

    // Registre, lu au clic SANS cache : l'établissement (SIRET) s'il existe, sinon l'entreprise (SIREN).
    const siret = await siretDe(prime.apporteurId);
    const reg = siret
      ? await lireRegistre(siret)
      : await lireEntrepriseParSiren(apporteur.siren ?? "");
    if (!reg.ok) return refus("registre");
    // Entreprise fermée : payée seulement si le contrat a pris fin et que le règlement ou le contrat le dit.
    const entrepriseFermee = !reg.entreprise.active;
    if (
      entrepriseFermee &&
      !(apporteur.resilieAt && (couvert || reglementPaieEntrepriseFermee(challenge.reglement)))
    )
      return refus("registre");
    // Sans mandat (ni contrat, ni accord ; ou activité cessée), aucune autofacture : la personne établit sa
    // facture. L'accord est relu sous le verrou de la prime.
    let surFacture = !couvert || entrepriseFermee;

    // Aucune commission retenue ne doit être en litige (à niveaux et présentation : déjà regardé).
    if (
      !presentation &&
      !parNiveau &&
      (await facturesContestees(prime.apporteurId, recompte.preuves)).size > 0
    )
      return refus("litige");

    // Un palier paie son TOTAL : un complément n'est que la différence avec le déjà engagé.
    const total = corrige ?? (palier ? palier.montantHtCents : challenge.primeHtCents);
    const montant = complement ? total - (await dejaEngageCents(prisma, prime)) : total;
    if (montant <= 0) return refus("deja_decidee");
    // La somme affichée : celle que la page a lue sur la prime ou sur son complément.
    const sommeAffichee = async (db: Pick<Tx, "challengePrime" | "challengePrimeVersement">) => {
      if (complement) {
        const v = await db.challengePrimeVersement.findMany({
          where: { primeId: id, statut: "a_valider" },
        });
        return v.find((x) => x.id === complement.id)?.montantHtCents;
      }
      const p = await db.challengePrime.findUnique({ where: { id } });
      return p
        ? (p.montantCorrigeHtCents ?? p.montantHtCents ?? challenge.primeHtCents)
        : undefined;
    };
    if (montantVu !== undefined) {
      if ((await sommeAffichee(prisma)) !== montantVu) return refus("montant_change");
      if (montant > montantVu) return refus("montant_plus_haut");
    }

    // Jour du rapport de chaque Journée : la date de versement promise en dépend. Inscrit, il ne bouge plus.
    let preuvesEcrites: typeof preuves = recompte.preuves;
    if (attenteApresRapport(challenge.reglement) !== null) {
      const etats = await etatDesJournees(comptage);
      preuvesEcrites = recompte.preuves.map((p, i) => {
        const rapportsRemisLe = etats[i]!.map((x) => x.rapportLe);
        if (!rapportsRemisLe.some(Boolean)) return p;
        const dernier = rapportsRemisLe.every(Boolean) ? [...rapportsRemisLe].sort().at(-1)! : null;
        return { ...p, rapportsRemisLe, ...(dernier ? { rapportRemisLe: dernier } : {}) };
      });
    }

    const vigilance = await statutApresVigilance(prime.apporteurId, montant, new Date());
    const maintenant = new Date();
    // Les valeurs du constat, figées AVANT l'écriture du recompte (elles vont dans la trace).
    const avant = {
      atteintLe: prime.atteintLe.toISOString(),
      nbJournees: prime.nbJournees,
      preuves: prime.preuves,
    };

    const commissionNeuve = (tx: Tx, factureId: string, montantCents: number) =>
      tx.commissionApporteur.create({
        data: {
          apporteurId: prime.apporteurId,
          presentationId: null,
          factureId,
          parrainage: false,
          activite: ACTIVITE_PRIME_CHALLENGE,
          palier: `${PREFIXE_PALIER_CHALLENGE}${challenge.id}`,
          prixPublicHtCents: null,
          factureHtCents: 0,
          montantCents,
          statut: vigilance.statut,
          regleAppliquee: "prime_challenge",
          versionContrat,
          // Chaque versement, complément compris : sans mandat, aucune autofacture.
          ...(surFacture
            ? {
                autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
                autofactureAttenteDepuis: maintenant,
              }
            : {}),
        },
        select: { id: true },
      });
    // Ce que la prime retient du palier payé (montant TOTAL), avec la version qui le fonde.
    const marquePalier = palier
      ? {
          palierRang: palier.marche,
          montantHtCents: corrige ?? palier.montantHtCents,
          versionReglement: challenge.version ?? 1,
          empreinteReglement: challenge.reglementSha256 ?? null,
        }
      : {};

    let origineChangee = false;
    let compteBaisse = false;
    let sommeChangee = false;
    // Toutes les écritures de versement passent par le même verrou, donc au même niveau d'isolation.
    let coupee = false;
    let montantPerime = false;
    const ecrit = await sousVerrouPrime(
      id,
      async (tx): Promise<{ commissionId: string; montantCents: number } | null> => {
        if (!couvert && !entrepriseFermee)
          surFacture = !(await accordActif(tx, prime.apporteurId, challenge.id));
        // Lot 5-C1 : une vente retirée depuis le recompte ne fonde pas la prime (même verrou que le retrait).
        if (
          challengesPaliersActifs() &&
          (await preuveEcarteeSousVerrou(tx, id, challenge.reglement, recompte.preuves))
        ) {
          origineChangee = true;
          return null;
        }
        // Lot 5-D5 : une autre prime a pris une de ces ventes depuis le recompte → rien n'est écrit.
        if (tenues !== null) {
          await verrouDesVentes(tx, prime.apporteurId);
          if (enTexte(await journeesTenuesAilleurs(tx, challenge, prime.apporteurId)) !== tenues) {
            origineChangee = true;
            return null;
          }
          if (lireSesNiveaux && (await primeCompriseDeplacee(personne, lireSesNiveaux))) {
            sommeChangee = true;
            return null;
          }
        }
        // Un encaissement rejeté a pu passer depuis le recompte : même verrou que lui, compte refait dessous.
        if (process.env.APPORTEUR_ENCAISSEMENT_REJETE_ENABLED === "true") {
          await verrouillerFacturesDesPreuves(tx, auClic.preuves);
          // Présentation : ce sont les Journées de la personne présentée qui se recomptent.
          const baisse = prime.presenteId
            ? !(await presentationEncoreDue(
                challenge,
                prime.presenteId,
                estPrimeRetablie(prime.motif),
              ))
            : (await recompter()).nbJournees < auClic.nbJournees;
          if (baisse) {
            compteBaisse = true;
            return null;
          }
        }
        // Relue SOUS VERROU : un second clic arrivé entre-temps ne crée rien.
        const relue = await tx.challengePrime.findUnique({ where: { id } });
        // Correction ou décision sur une Journée arrivée pendant ce clic : la somme calculée est périmée.
        if (
          (relue && (relue.montantCorrigeHtCents ?? null) !== corrige) ||
          (paliersActifs &&
            (await empreinteDecisions(tx, prime.challengeId, prime.apporteurId)) !== decisionsVues)
        ) {
          sommeChangee = true;
          return null;
        }
        // Constat passé pendant ce clic : la somme affichée ne vaut plus.
        if (montantVu !== undefined && (await sommeAffichee(tx)) !== montantVu) {
          montantPerime = true;
          return null;
        }
        const recompteEcrit = {
          nbJournees: recompte.nbJournees,
          preuves: preuvesEcrites as unknown as Prisma.InputJsonValue,
        };
        if (complement && palier) {
          if (!relue || relue.statut !== "validee" || !relue.commissionId) return null;
          const premiere = await tx.commissionApporteur.findUnique({
            where: { id: relue.commissionId },
          });
          if (!premiere || STATUTS_COMMISSION_ETEINTE.includes(premiere.statut)) return null;
          await rangerVersementsAnnules(tx, relue);
          const reste = total - (await dejaEngageCents(tx, relue));
          if (reste <= 0) return null;
          if (montantVu !== undefined && reste > montantVu) {
            montantPerime = true;
            return null;
          }
          const lignes = await tx.challengePrimeVersement.findMany({ where: { primeId: id } });
          const attendu = lignes.find((v) => v.id === complement.id);
          if (attendu?.statut !== "a_valider") return null;
          const existant = lignes.find((v) => v.palierRang === palier.marche);
          if (existant && !versementLibre(existant)) return null;
          // La prime d'abord : la base refuse un total de versements validés au-dessus de son montant.
          await tx.challengePrime.updateMany({
            where: { id, statut: "validee" },
            data: {
              ...marquePalier,
              ...recompteEcrit,
              // « Garder la prime » portait sur l'ancienne somme : elle ne protège pas ce complément.
              ...((relue.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE)
                ? { motif: motifGardantLaMarque(relue.motif, "complément validé") }
                : {}),
            },
          });
          // Un palier plus bas que celui en attente se verse sur sa propre ligne ; l'autre reste à valider.
          const versement =
            existant ??
            (await tx.challengePrimeVersement.create({
              data: {
                primeId: id,
                palierRang: palier.marche,
                montantHtCents: reste,
                statut: "a_valider",
              },
            }));
          // Rangée sous l'identifiant du VERSEMENT : l'unicité de la première n'est jamais touchée. Un
          // complément rouvert après une baisse a déjà une ligne (annulée) sous cet identifiant.
          const deja = await tx.commissionApporteur.findFirst({
            where: { factureId: versement.id, apporteurId: relue.apporteurId },
            select: { id: true },
          });
          const commission = await commissionNeuve(tx, deja ? randomUUID() : versement.id, reste);
          const maj = await tx.challengePrimeVersement.updateMany({
            where: { id: versement.id, statut: versement.statut },
            data: {
              statut: "validee",
              montantHtCents: reste,
              commissionId: commission.id,
              decideePar: s.adminId,
              decideeAt: maintenant,
              motif: null,
            },
          });
          if (maj.count !== 1) throw new Error(MESSAGE_DEJA_DECIDEE);
          const plusHaut = aVerser?.find((p) => p.marche === complement.palierRang);
          if (versement.id !== complement.id && plusHaut && plusHaut.montantHtCents > total)
            await tx.challengePrimeVersement.updateMany({
              where: { id: complement.id, statut: "a_valider" },
              data: { montantHtCents: plusHaut.montantHtCents - total },
            });
          return { commissionId: commission.id, montantCents: reste };
        }
        if (!relue || relue.statut !== "a_valider") return null;
        if (presentation) {
          // Une coupure passée depuis le contrôle arrête tout ; une coupure en cours attend cette écriture.
          const liens = await tx.$queryRaw<unknown[]>`
            SELECT 1 FROM "presentations_contact"
            WHERE "presente_id" = ${prime.presenteId}::uuid AND "coupe_le" IS NULL FOR SHARE`;
          if (liens.length === 0) {
            coupee = true;
            return null;
          }
        }
        const commission = await commissionNeuve(tx, prime.id, montant);
        const maj = await tx.challengePrime.updateMany({
          where: { id, statut: "a_valider" },
          data: {
            statut: "validee",
            decideePar: s.adminId,
            decideeAt: maintenant,
            motif: motifJalon
              ? motifGardantLaMarque(relue.motif, motifJalon)
              : estPrimeRetablie(relue.motif)
                ? MARQUE_PRIME_RETABLIE
                : null,
            commissionId: commission.id,
            ...marquePalier,
            // Les valeurs du recompte remplacent celles du constat (les anciennes sont dans la trace).
            atteintLe: atteintLeRecompte,
            ...recompteEcrit,
          },
        });
        if (maj.count !== 1) throw new Error(MESSAGE_DEJA_DECIDEE);
        if (palier)
          await tx.challengePrimeVersement.create({
            data: {
              primeId: prime.id,
              palierRang: palier.marche,
              montantHtCents: montant,
              statut: "validee",
              commissionId: commission.id,
              decideePar: s.adminId,
              decideeAt: maintenant,
            },
          });
        return { commissionId: commission.id, montantCents: montant };
      },
    );
    // « Réessayez » : le clic suivant recompte sans la vente retirée.
    if (origineChangee) return refus("technique");
    if (sommeChangee) return refus("somme_changee");
    if (montantPerime) return refus("montant_change");
    if (!ecrit)
      return refus(
        coupee ? "presentation_coupee" : compteBaisse ? "compte_baisse" : "deja_decidee",
      );
    await tracer("challenge_prime.validee", id, s.adminId, {
      statut: "validee",
      challengeId: challenge.id,
      apporteurId: prime.apporteurId,
      commissionId: ecrit.commissionId,
      montantCents: ecrit.montantCents,
      ...(palier ? { palierRang: palier.marche, complement: !!complement } : {}),
      nbJournees: recompte.nbJournees,
      atteintLe: atteintLeRecompte.toISOString(),
      avant,
      statutVigilance: vigilance.statut,
      origineControleeALaMain: true,
      ...(surFacture ? { factureParLApporteur: true } : {}),
      ...(entrepriseFermee ? { entrepriseFermee: true } : {}),
      ...(motifLien ? { lienClientVerifie: motifLien } : {}),
      ...(jalon ? { jalon: jalon.etat, jalonMotif: jalon.motif } : {}),
    });
    if (jalon?.etat === "rouge")
      await alerteInterne({
        jobId: `challenge-presentation-jalon-${id}`,
        code: "challenge_presentation_jalon",
        titre: "Présentation : indicateur du jalon au rouge",
        message:
          "Une prime de présentation a été validée alors que l'indicateur du jalon est au rouge.",
        cibleType: "challenge_prime",
        cibleId: id,
        maintenant,
      });
    // Après la transaction, comme les autres créations de commission : le franchissement du seuil
    // de vigilance déclenche la demande de pièces. Son échec ne remet pas en cause l'écriture.
    if (vigilance.demander) {
      try {
        await demanderVigilance(prime.apporteurId, "premiere");
      } catch (err) {
        Sentry.captureException(erreurNeutre(err, "apporteurs"), {
          tags: { action: "apporteurs-prime-vigilance" },
        });
      }
    }
    // Éteint par défaut ; ne lève jamais. Un second clic a déjà été refusé plus haut.
    await annoncerPrimeValidee({
      commissionId: ecrit.commissionId,
      titre: challenge.titre,
      complement: !!complement,
      sansAvenant: voie === "facture_apporteur",
    });
    // Après la validation comme après une correction : une alerte, jamais un refus.
    const plafondDepasse = await alerterPlafond(
      { id: prime.id, apporteurId: prime.apporteurId, atteintLe: atteintLeRecompte },
      total,
    );
    return {
      ok: true,
      ...(plafondDepasse ? { plafondDepasse: true as const } : {}),
      ...(montantVu !== undefined && ecrit.montantCents < montantVu
        ? { verseCents: ecrit.montantCents, attendCents: montantVu - ecrit.montantCents }
        : {}),
    };
  } catch (err) {
    if (estDejaDecidee(err)) return refus("deja_decidee");
    if (err instanceof PrixMinimumNonRegle) return refus("prix_minimum");
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-valider" },
    });
    return refus("technique");
  }
}

/**
 * « Ramener au niveau atteint » : une ligne déjà sur autofacture, suspendue parce que le niveau a baissé
 * avant le virement, est neutralisée par un avoir d'autofacture, puis remplacée par UNE ligne neuve de ce
 * qui manque pour atteindre le total du niveau. Ce qui est viré reste acquis. Sous le verrou de la prime.
 *
 * L'avoir est écrit hors de la transaction du verrou : s'il passe et que la suite échoue, la suspension
 * reste posée sur la ligne retenue, et un second clic termine sans reprendre deux fois.
 */
export async function ramenerAuNiveau(id: string, motif: string): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!challengesPaliersActifs()) return refus("eteint");
  if (!UUID.test(id)) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  try {
    const prime = await prisma.challengePrime.findUnique({ where: { id } });
    if (!prime) return refus("inconnu");
    if (prime.statut !== "validee") return refus("deja_decidee");
    // Une prime de présentation n'a pas de niveaux.
    if (prime.presenteId) return refus("rien_a_ramener");
    const challenge = await prisma.challengeApporteur.findUnique({
      where: { id: prime.challengeId },
    });
    if (!challenge) return refus("inconnu");
    const apporteur = await prisma.apporteurReseau.findUnique({
      where: { id: prime.apporteurId },
      select: { signatureApporteur: true, signeParSocieteAt: true, resilieAt: true },
    });
    if (!apporteur) return refus("inconnu");
    const paliers = (
      await lirePaliers([
        {
          id: challenge.id,
          version: challenge.version ?? null,
          niveau: challenge.niveau ?? null,
          seuil: challenge.seuil,
          primeHtCents: challenge.primeHtCents,
        },
      ])
    ).get(challenge.id);
    if (!paliers) return refus("source");

    // Le compte est relu AU CLIC, par la même source que le constat : le niveau couvert par le contrat.
    const recompte = await recompterPrime(
      { ...challenge, seuil: paliers[0]!.seuil, ...propreALaPrime(prime) },
      prime.apporteurId,
      estPrimeRetablie(prime.motif),
    );
    // Même jour regardé qu'à la validation et au constat : la commande ou la facture, selon le règlement.
    const vu = await preuvesSousContrat(
      recompte,
      apporteur,
      challenge.reglement,
      paliers[0]!.seuil,
    );
    const lireSesNiveaux = () =>
      niveauxAuClic(challenge, paliers, prime.apporteurId, prime, recompte.nbJournees);
    const personne = await lireSesNiveaux();
    const { pourGarder } = personne;
    const couverts = paliersCouverts(pourGarder, vu.preuves, vu.contrat).map((x) => x.palier);
    const plusHaut = couverts.at(-1);
    // Illisible : la ligne ramenée serait recréée au montant publié d'un niveau visé.
    if (personne.comprise.etat === "illisible" && personne.interdit(plusHaut?.marche))
      return refusComprise(personne);

    const vigilance = await statutApresVigilance(
      prime.apporteurId,
      plusHaut?.montantHtCents ?? 0,
      new Date(),
    );
    const versionContrat = versionContratSignee(apporteur.signatureApporteur);

    const decision = await sousVerrouPrime(id, async (tx) => {
      const relue = await tx.challengePrime.findUnique({ where: { id } });
      if (!relue || relue.statut !== "validee" || !relue.commissionId)
        return { fin: refus("deja_decidee") };
      await verrouDesVentes(tx, relue.apporteurId);
      if (await primeCompriseDeplacee(personne, lireSesNiveaux))
        return { fin: refus("somme_changee") };
      // Jamais plus que la somme VALIDÉE : si le compte est remonté au-dessus depuis un premier essai échoué,
      // le reste est un complément, qui passe par la validation et ses contrôles.
      let niveau: { marche: number; montantHtCents: number } | undefined =
        [...couverts].reverse().find((x) => x.montantHtCents <= (relue.montantHtCents ?? 0)) ??
        couverts[0];
      // Montant corrigé à la main : jamais plus que lui, ni ramené sous lui tant qu'un niveau le couvre.
      const corrige = relue.montantCorrigeHtCents ?? null;
      if (corrige !== null && plusHaut)
        niveau = {
          marche: niveau!.marche,
          montantHtCents: Math.min(corrige, plusHaut.montantHtCents),
        };
      const versements = await tx.challengePrimeVersement.findMany({ where: { primeId: id } });
      // TOUTES les lignes de la prime, versement retiré compris : un premier essai a pu échouer après
      // l'avoir, et le constat a alors déjà rangé le versement.
      const ids = [
        ...new Set(
          [relue.commissionId, ...versements.map((v) => v.commissionId)].filter(
            (x): x is string => !!x,
          ),
        ),
      ];
      const lignes: Commission[] = [];
      for (const cid of ids) {
        const c = await tx.commissionApporteur.findUnique({ where: { id: cid } });
        if (c) lignes.push(c);
      }
      const aRamener = lignes.filter(
        (c) =>
          c.statut !== "versee" &&
          !!c.litigeDepuis &&
          (c.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_NIVEAU_A_VERIFIER),
      );
      if (aRamener.length === 0) return { fin: refus("rien_a_ramener") };
      const vivante = (c: Commission) => !STATUTS_COMMISSION_ETEINTE.includes(c.statut);
      const somme = (l: Commission[]) => l.reduce((n, c) => n + (c.montantCents ?? 0), 0);
      const vivantes = lignes.filter(vivante);
      if (!niveau) {
        // Plus aucun niveau atteint : on ne termine que si tout ce qui était à ramener est déjà éteint
        // (coupure après les avoirs). La prime redit alors les seules sommes restantes.
        const restent = vivantes.filter((c) => !aRamener.includes(c));
        if (aRamener.some(vivante) || restent.length === 0) return { fin: refus("sous_seuil") };
        const rangs = versements
          .filter((v) => restent.some((c) => c.id === v.commissionId))
          .map((v) => v.palierRang);
        niveau = {
          marche: rangs.length > 0 ? Math.max(...rangs) : (relue.palierRang ?? 1),
          montantHtCents: somme(restent),
        };
      }
      const dejaNeutralisee = aRamener.some((c) => !vivante(c));
      if (!dejaNeutralisee && somme(vivantes) <= niveau.montantHtCents)
        return { fin: refus("compte_remonte") };

      const maintenant = new Date();
      const neutralisees = new Set(aRamener.map((c) => c.id));
      // Un lot commandé règle cette ligne : l'avoir ne reprendrait pas la récompense. La commande d'abord.
      if (neutralisees.has(relue.commissionId)) {
        const lotCommande = await tx.challengeRemiseLot.findFirst({
          where: { primeId: id, statut: "commande" },
          select: { id: true },
        });
        if (lotCommande) return { fin: refus("lot_commande") };
      }
      // Le motif couvre le second clic : la facture déjà retirée, la ligne n'en porte plus la référence.
      const surAccord = !!(await accordActif(tx, relue.apporteurId, relue.challengeId));
      const surFacture = aRamener.some(
        (c) =>
          estFactureRecue(c.autofactureNumero) ||
          (!surAccord && c.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR),
      );
      for (const c of aRamener) {
        const r = await reprendreCommission(tx, c, {
          motif: m,
          annulationLe: c.litigeDepuis!,
          maintenant,
          adminId: s.adminId,
          prevenir: true,
        });
        if ("fin" in r) return { fin: r.fin };
      }

      // Les versements d'abord, la prime en dernier : la base refuse un total au-dessus d'elle.
      const sorties = versements.filter(
        (v) => !!v.commissionId && neutralisees.has(v.commissionId),
      );
      if (sorties.length > 0)
        await tx.challengePrimeVersement.updateMany({
          where: { id: { in: sorties.map((v) => v.id) } },
          data: { statut: "reprise", motif: MOTIF_COMPLEMENT_RETIRE, decideeAt: maintenant },
        });
      const restantes = vivantes.filter((c) => !neutralisees.has(c.id));
      const neuveCents = Math.max(0, niveau.montantHtCents - somme(restantes));
      let neuve: string | null = null;
      if (neuveCents > 0) {
        const commission = await tx.commissionApporteur.create({
          data: {
            apporteurId: relue.apporteurId,
            presentationId: null,
            factureId: randomUUID(),
            parrainage: false,
            activite: ACTIVITE_PRIME_CHALLENGE,
            palier: `${PREFIXE_PALIER_CHALLENGE}${challenge.id}`,
            prixPublicHtCents: null,
            factureHtCents: 0,
            montantCents: neuveCents,
            statut: vigilance.statut,
            regleAppliquee: "prime_challenge",
            versionContrat,
            // Sans mandat, la ligne ramenée attend elle aussi la facture de la personne.
            ...(surFacture
              ? {
                  autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
                  autofactureAttenteDepuis: maintenant,
                }
              : {}),
          },
          select: { id: true },
        });
        neuve = commission.id;
        // Une ligne par marche : celle du niveau atteint, sauf si une somme restante la porte ; alors
        // celle que la ligne neutralisée vient de libérer.
        const portee = (v: { commissionId: string | null }) =>
          restantes.some((c) => c.id === v.commissionId);
        const marche = niveau.marche;
        const auNiveau = versements.find((v) => v.palierRang === marche);
        const place = auNiveau && !portee(auNiveau) ? auNiveau : auNiveau ? sorties.at(-1) : null;
        const valide = {
          statut: "validee",
          motif: null,
          montantHtCents: neuveCents,
          commissionId: neuve,
          decideePar: s.adminId,
          decideeAt: maintenant,
        } as const;
        if (place)
          await tx.challengePrimeVersement.updateMany({ where: { id: place.id }, data: valide });
        else if (!auNiveau)
          await tx.challengePrimeVersement.create({
            data: { primeId: id, palierRang: niveau.marche, ...valide },
          });
        else throw new Error("prime : aucune marche libre pour la ligne ramenée");
      }

      const reste = somme(restantes) + neuveCents;
      const premiere = neutralisees.has(relue.commissionId)
        ? (neuve ?? restantes[0]!.id)
        : relue.commissionId;
      const rang =
        reste <= niveau.montantHtCents
          ? niveau.marche
          : Math.max(
              niveau.marche,
              ...versements
                .filter((v) => restantes.some((c) => c.id === v.commissionId))
                .map((v) => v.palierRang),
            );
      const maj = await tx.challengePrime.updateMany({
        where: { id, statut: "validee" },
        data: {
          commissionId: premiere,
          montantHtCents: reste,
          palierRang: rang,
          ...(corrige !== null && reste > 0 ? { montantCorrigeHtCents: reste } : {}),
        },
      });
      if (maj.count !== 1) throw new Error(MESSAGE_DEJA_DECIDEE);
      // La suspension a fait son office : la ligne neutralisée ne doit plus être reprise par un clic.
      await tx.commissionApporteur.updateMany({
        where: { id: { in: [...neutralisees] } },
        data: { litigeDepuis: null, litigeMotif: null },
      });
      return {
        avant: {
          montantCents: relue.montantHtCents,
          palierRang: relue.palierRang,
          commissionId: relue.commissionId,
        },
        apres: { montantCents: reste, palierRang: rang, commissionId: premiere },
        niveauAtteint: niveau.marche,
        neutralisees: [...neutralisees],
        commissionNeuve: neuve,
        neuveCents,
      };
    });
    if ("fin" in decision) return decision.fin!;
    await tracer("challenge_prime.ramenee_au_niveau", id, s.adminId, {
      motif: m,
      ...decision,
    });
    if (decision.commissionNeuve && vigilance.demander) {
      try {
        await demanderVigilance(prime.apporteurId, "premiere");
      } catch (err) {
        Sentry.captureException(erreurNeutre(err, "apporteurs"), {
          tags: { action: "apporteurs-prime-vigilance" },
        });
      }
    }
    return { ok: true };
  } catch (err) {
    if (estDejaDecidee(err)) return refus("deja_decidee");
    if (err instanceof PrixMinimumNonRegle) return refus("prix_minimum");
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-ramener" },
    });
    return refus("technique");
  }
}

/** Refuse une prime `a_valider` : le motif est obligatoire, de 3 à 300 caractères. */
export async function refuserPrime(
  id: string,
  motif: string,
  complementVise?: string | null,
): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!UUID.test(id)) return refus("inconnu");
  const m = motif.trim();
  if (m.length < 3 || m.length > 300) return refus("motif");
  try {
    const lue = await prisma.challengePrime.findUnique({
      where: { id },
      select: { apporteurId: true },
    });
    const r = await sousVerrouPrime(id, async (tx) => {
      if (lue) await verrouDesVentes(tx, lue.apporteurId);
      return tx.challengePrime.updateMany({
        where: { id, statut: "a_valider" },
        data: { statut: "refusee", motif: m, decideePar: s.adminId, decideeAt: new Date() },
      });
    });
    if (r.count !== 1) {
      // Prime déjà validée : c'est son complément en attente qu'on refuse, pas la prime.
      const v = challengesPaliersActifs() ? await complementEnAttente(id, complementVise) : null;
      if (!v) return refus("deja_decidee");
      const fait = await sousVerrouPrime(id, async (tx) => {
        if (lue) await verrouDesVentes(tx, lue.apporteurId);
        return tx.challengePrimeVersement.updateMany({
          where: { id: v.id, statut: "a_valider" },
          data: { statut: "refusee", motif: m, decideePar: s.adminId, decideeAt: new Date() },
        });
      });
      if (fait.count !== 1) return refus("deja_decidee");
      await tracer("challenge_prime.complement_refuse", id, s.adminId, {
        statut: "refusee",
        motif: m,
        complement: true,
        versementId: v.id,
        palierRang: v.palierRang,
      });
      return { ok: true };
    }
    await tracer("challenge_prime.refusee", id, s.adminId, { statut: "refusee", motif: m });
    return { ok: true };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-refuser" },
    });
    return refus("technique");
  }
}

/**
 * Rétablit ce qu'un refus a écarté : une prime refusée (refus automatique après un avoir sur une commande
 * mixte, ou refus d'une personne) redevient « à valider », ou un complément refusé par une personne. Geste
 * humain motivé, tracé. RIEN n'est versé : la validation reste à faire, avec tous ses contrôles. Sur une
 * prime rétablie, l'avoir mixte est porté sur l'autre prestation si le reste payé couvre les Journées,
 * SEULEMENT si la personne atteste avoir lu l'avoir (`avoirHorsJournees`).
 */
export async function retablirPrime(
  id: string,
  motif: string,
  versementId?: string | null,
  avoirHorsJournees = false,
): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!challengesPaliersActifs()) return refus("eteint");
  if (!UUID.test(id) || (versementId && !UUID.test(versementId))) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  try {
    // La décision effacée, gardée pour la trace.
    let avant: Record<string, unknown> = {};
    const decision = (d: {
      motif: string | null;
      decideePar: string | null;
      decideeAt: Date | null;
    }) => ({
      motif: d.motif,
      decideePar: d.decideePar,
      decideeAt: d.decideeAt?.toISOString() ?? null,
    });
    const fait = await sousVerrouPrime(id, async (tx) => {
      const prime = await tx.challengePrime.findUnique({ where: { id } });
      if (!prime) return "inconnu" as const;
      await verrouDesVentes(tx, prime.apporteurId);
      avant = decision(prime);
      // Après une demande d'effacement, plus rien ne se rouvre.
      if ((prime.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD)) return "deja_decidee" as const;
      if (versementId) {
        if (prime.statut !== "validee") return "deja_decidee" as const;
        // Refusé par une personne seulement : ce que le constat retire, il le rouvre lui-même.
        const v = (await tx.challengePrimeVersement.findMany({ where: { primeId: id } })).find(
          (x) => x.id === versementId,
        );
        if (
          !v ||
          v.statut !== "refusee" ||
          v.decideePar === null ||
          (v.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD)
        )
          return "deja_decidee" as const;
        avant = decision(v);
        const u = await tx.challengePrimeVersement.updateMany({
          where: { id: versementId, statut: "refusee" },
          data: { statut: "a_valider", motif: null, decideePar: null, decideeAt: null },
        });
        return u.count === 1 ? null : ("deja_decidee" as const);
      }
      const marque = avoirHorsJournees ? ` ${MARQUE_PRIME_RETABLIE}` : "";
      const u = await tx.challengePrime.updateMany({
        where: { id, statut: "refusee" },
        data: {
          statut: "a_valider",
          motif: `${m.slice(0, 300 - marque.length)}${marque}`,
          decideePar: null,
          decideeAt: null,
        },
      });
      return u.count === 1 ? null : ("deja_decidee" as const);
    });
    if (fait) return refus(fait);
    await tracer("challenge_prime.retablie", id, s.adminId, {
      statut: "a_valider",
      motif: m,
      avant,
      ...(versementId ? { complement: true, versementId } : { avoirHorsJournees }),
    });
    return { ok: true };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-retablir" },
    });
    return refus("technique");
  }
}

export async function validerPrimeAction(fd: FormData): Promise<void> {
  const id = texte(fd, "id");
  const challengeId = texte(fd, "challengeId");
  const r = await validerPrime(
    id,
    texte(fd, "origine") === "on",
    texte(fd, "lien"),
    texte(fd, "versement") || null,
    // Absent ou illisible : aucune somme n'a été montrée, rien ne s'écrit.
    /^\d{1,10}$/.test(texte(fd, "montant")) ? Number(texte(fd, "montant")) : -1,
  );
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  const partielle =
    r.verseCents === undefined ? "" : `&verse=${r.verseCents}&attend=${r.attendCents}`;
  redirect(
    `${primesListe(challengeId)}?retour=validee${partielle}${r.plafondDepasse ? "&plafond=1" : ""}`,
  );
}

/** Relance le constat d'UN challenge (passage manqué, interrupteur allumé en retard). Rôle le plus élevé seul. */
export async function relancerConstat(
  challengeId: string,
): Promise<{ ok: true; creees: number } | { ok: false; code: CodeErreurPrime; message: string }> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!UUID.test(challengeId)) return refus("inconnu");
  try {
    const { creees, interrompu } = await constaterChallengesAvecEtat(new Date(), { challengeId });
    if (interrompu) return refus(`constat_${interrompu}`);
    // Réglage des présentations éteint : rien n'est lu.
    const presentations = await constaterPresentations(new Date(), { challengeId });
    if (presentations.interrompu) return refus("constat_technique");
    const total = creees + presentations.creees;
    await tracer("challenge.constat_relance", challengeId, s.adminId, { creees: total });
    return { ok: true, creees: total };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-relancer-constat" },
    });
    return refus("constat_technique");
  }
}

export async function relancerConstatAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await relancerConstat(challengeId);
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=constat&n=${r.creees}`);
}

export async function refuserPrimeAction(fd: FormData): Promise<void> {
  const id = texte(fd, "id");
  const challengeId = texte(fd, "challengeId");
  const r = await refuserPrime(id, texte(fd, "motif"), texte(fd, "versement") || null);
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=refusee`);
}

type Tx = Prisma.TransactionClient;

/**
 * Une panne de l'e-mail d'avis ne doit JAMAIS faire échouer l'écriture du statut : l'argent a déjà
 * bougé, et une erreur ici laisserait la prime « à reprendre » avec une commission déjà annulée.
 */
async function sansBloquer(envoi: () => Promise<unknown>): Promise<void> {
  try {
    await envoi();
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-avis-email" },
    });
  }
}

/** La ligne de reprise déjà posée sur cette commission versée, s'il y en a une (relue sous verrou). */
async function repriseLiee(
  tx: Tx,
  commission: { id: string; apporteurId: string },
): Promise<{ id: string } | null> {
  return tx.commissionApporteur.findFirst({
    where: {
      apporteurId: commission.apporteurId,
      palier: `${PREFIXE_PALIER_REPRISE}${commission.id}`,
    },
    select: { id: true },
  });
}

type Commission = NonNullable<Awaited<ReturnType<Tx["commissionApporteur"]["findUnique"]>>>;

/**
 * Reprise d'une commission de prime DÉJÀ VIRÉE (prochaine autofacture). Rejeu après un échec
 * partiel : la reprise déjà posée est reconnue et la prime se termine, jamais deux reprises.
 */
async function reprendreVersee(
  tx: Tx,
  commission: Commission,
  motif: string,
  annulationLe: Date,
  maintenant: Date,
  prevenir = true,
): Promise<ResultatPrime | { ok: true }> {
  // Payée sur la facture de la personne : un avoir d'autofacture de notre part serait faux.
  if (estFactureRecue(commission.autofactureNumero))
    return { ok: false, code: "reprise_impossible", message: MESSAGE_PRIME_PAYEE_SUR_FACTURE };
  if (await accordRetirePourLaPiece(commission))
    return { ok: false, code: "reprise_impossible", message: MESSAGE_ACCORD_RETIRE };
  const montant = commission.montantCents ?? 0;
  const deja = await repriseLiee(tx, commission);
  let repriseId: string | undefined = deja?.id;
  if (!deja) {
    const r = await enregistrerReprise({
      commissionId: commission.id,
      apporteurId: commission.apporteurId,
      demandeeCents: montant,
      motif,
      annulationLe,
      maintenant,
    });
    if (!r.ok) return { ok: false, code: "reprise_impossible", message: r.message };
    repriseId = r.repriseId;
  }
  if (!prevenir) return { ok: true };
  await sansBloquer(() =>
    prevenirAjustement({
      apporteurId: commission.apporteurId,
      ligneId: commission.id,
      type: "reprise",
      avantCents: montant,
      reprisCents: montant,
      annulationLe,
      ...(repriseId ? { repriseId } : {}),
    }),
  );
  return { ok: true };
}

/** Un nouveau motif n'efface ni la marque d'une demande d'effacement, ni celle d'une prime rétablie. */
const motifGardantLaMarque = (ancien: string | null, motif: string): string => {
  const marques = [
    (ancien ?? "").includes(MOTIF_EFFACEMENT_RGPD) && !motif.includes(MOTIF_EFFACEMENT_RGPD)
      ? ` (${MOTIF_EFFACEMENT_RGPD})`
      : "",
    estPrimeRetablie(ancien) && !estPrimeRetablie(motif) ? ` ${MARQUE_PRIME_RETABLIE}` : "",
  ].join("");
  return `${motif.slice(0, 300 - marques.length)}${marques}`;
};

type Argent = "rien" | "annulee" | "retenue" | "reprise";

/**
 * Reprend UNE commission de prime selon son état : pas encore facturée → annulée ; facturée mais pas
 * virée → retenue par un avoir d'autofacture ; déjà virée → reprise sur la prochaine autofacture.
 * Déjà éteinte (rejeu après un échec partiel) : rien. Une seule fonction pour toutes les reprises.
 */
async function reprendreCommission(
  tx: Tx,
  lue: Commission,
  o: { motif: string; annulationLe: Date; maintenant: Date; adminId: string; prevenir: boolean },
): Promise<{ argent: Argent; factureRetiree?: true } | { fin: ResultatPrime }> {
  // Relue : une ligne d'avant, sur la même facture reçue, a pu la retirer et libérer celle-ci.
  const commission = estFactureRecue(lue.autofactureNumero)
    ? ((await tx.commissionApporteur.findUnique({ where: { id: lue.id } })) ?? lue)
    : lue;
  const montant = commission.montantCents ?? 0;
  const echec = (message: string) => ({
    fin: { ok: false, code: "reprise_impossible", message } as const,
  });
  if (commission.statut === "versee") {
    const r = await reprendreVersee(
      tx,
      commission,
      o.motif,
      o.annulationLe,
      o.maintenant,
      o.prevenir,
    );
    return r.ok ? { argent: "reprise" } : { fin: r };
  }
  if (estFactureRecue(commission.autofactureNumero)) {
    // Facture reçue pas encore virée : elle est retirée, puis la commission s'annule. Aucun avoir de nous.
    const reference = commission.autofactureNumero!;
    if (!(await retirerFactureRecue(tx, reference, o.adminId, o.maintenant)))
      return echec("La facture de la personne ne peut plus être retirée.");
    const r = await annulerCommission(commission.id, o.motif, o.adminId, undefined, tx);
    // L'erreur annule la transaction : la facture reste acceptée.
    if (!r.ok) throw new Error(r.message);
    return { argent: "annulee", factureRetiree: true };
  }
  if (commission.statut === "due" && commission.autofactureNumero) {
    if (await accordRetirePourLaPiece(commission)) return echec(MESSAGE_ACCORD_RETIRE);
    const r = await retenir(
      {
        id: commission.id,
        apporteurId: commission.apporteurId,
        statut: commission.statut,
        montantCents: montant,
        autofactureNumero: commission.autofactureNumero,
        autofactureEmiseAt: commission.autofactureEmiseAt,
        parrainage: commission.parrainage,
      },
      o.motif,
      o.maintenant,
      `reprise de prime de challenge au ${jourParis(o.maintenant)}`,
    );
    if (!r.ok || !r.numero)
      return echec(r.avertissement ?? "La retenue n'a pas pu être enregistrée.");
    const numeroAvoir = r.numero;
    if (o.prevenir)
      await sansBloquer(() => prevenirRetenue(commission.apporteurId, numeroAvoir, r.avoir));
    return { argent: "retenue" };
  }
  if (["a_qualifier", "due", "en_attente_vigilance"].includes(commission.statut)) {
    // Dans la transaction : le retrait de la facture vient d'écrire sur cette ligne.
    const r = await annulerCommission(commission.id, o.motif, o.adminId, undefined, tx);
    if (!r.ok) return echec(r.message);
    // Ligne libérée par le retrait de sa facture : aucun e-mail, comme pour la première ligne.
    if (o.prevenir && !estFactureRecue(lue.autofactureNumero))
      await sansBloquer(() =>
        prevenirAjustement({
          apporteurId: commission.apporteurId,
          ligneId: commission.id,
          type: "annulee",
          avantCents: montant,
          annulationLe: o.annulationLe,
        }),
      );
    return { argent: "annulee" };
  }
  if (commission.statut !== "annulee" && commission.statut !== "retenue")
    return echec("La commission de cette prime n'est pas dans un état qui permet la reprise.");
  return { argent: "rien" };
}

/** Les versements repris passent à « reprise », APRÈS l'argent : un échec partiel reste visible. */
async function marquerVersementsRepris(
  tx: Tx,
  prime: { id: string; palierRang?: number | null; commissionId: string | null },
  ids: ReadonlyArray<string | null>,
): Promise<void> {
  const repris = ids.filter((v): v is string => v !== null);
  if (!aDesVersements(prime) || repris.length === 0) return;
  await tx.challengePrimeVersement.updateMany({
    where: { id: { in: repris } },
    data: { statut: "reprise" },
  });
}

/** Le motif d'une décision sur une prime : 3 à 300 caractères, sinon `null`. */
function motifValide(motif: string): string | null {
  const m = motif.trim();
  return m.length < 3 || m.length > 300 ? null : m;
}

type ChallengeLu = NonNullable<Awaited<ReturnType<typeof prisma.challengeApporteur.findUnique>>>;

/** Prime ordinaire : le seuil est-il encore atteint ? */
async function compteOrdinaireDu(
  challenge: ChallengeLu,
  prime: Parameters<typeof propreALaPrime>[0] & { apporteurId: string },
  retablie: boolean,
): Promise<boolean> {
  const { apporteurId } = prime;
  const brut = await recompterPrime(
    { ...challenge, ...propreALaPrime(prime) },
    apporteurId,
    retablie,
  );
  const r = await recompteDeLaPrimeValidee(brut, apporteurId, challenge.reglement, challenge.seuil);
  return seuilAtteint(r.nbJournees, challenge.seuil) && r.atteintLe !== null;
}

/** Un niveau peut-il encore naître sur la période de cette prime (paiements et rattrapage compris) ? */
function periodeEncoreOuverte(
  c: ChallengeApporteur,
  prime: Parameters<typeof fenetreDeLaPrime>[0],
): boolean {
  let f: Fenetre | null = null;
  if (naitAuFranchissement(c))
    f = {
      debutLe: c.debutLe.toISOString().slice(0, 10),
      finLe: c.finLe.toISOString().slice(0, 10),
      paiementJusquAu: c.paiementJusquAu?.toISOString().slice(0, 10) ?? null,
    };
  // Premiers pas : la période de l'apporteur, écrite avec sa prime.
  else if (niveauDe(c) === "demarrage") f = fenetreDeLaPrime(prime);
  return f !== null && creationCarteOuverte(f, jourParisDe(new Date()));
}

/**
 * Confirme la reprise d'une prime `a_reprendre` : CHACUNE de ses commissions pas encore virées suit la
 * règle des commissions. Ce qui est déjà viré reste acquis : la prime redevient alors « validée », réduite à
 * cette somme. La prime ne change d'état que si tout l'argent a suivi ; sinon elle reste `a_reprendre`,
 * message d'échec tel quel, et un second clic termine sans rien reprendre deux fois.
 */
export async function confirmerReprisePrime(id: string, motif: string): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!UUID.test(id)) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  try {
    const prime = await prisma.challengePrime.findUnique({ where: { id } });
    if (!prime) return refus("inconnu");
    if (prime.statut !== "a_reprendre") return refus("deja_decidee");
    const challenge = await prisma.challengeApporteur.findUnique({
      where: { id: prime.challengeId },
    });
    if (!challenge) return refus("inconnu");

    // Le compte est relu AU CLIC, par la même source que le constat.
    const du = prime.presenteId
      ? await presentationEncoreDue(challenge, prime.presenteId, estPrimeRetablie(prime.motif))
      : await compteOrdinaireDu(challenge, prime, estPrimeRetablie(prime.motif));
    if (du) return refus("compte_remonte");
    // Carte de l'année et Premiers pas : une reprise confirmée ferme la prime pour toute la période, alors que
    // chaque niveau atteint ensuite resterait dû. Tant qu'il peut l'être, la somme reste suspendue.
    if (challengesPaliersActifs() && periodeEncoreOuverte(challenge, prime))
      return refus("reprise_periode_ouverte");

    const decision = await sousVerrouPrime(id, async (tx) => {
      // Relue SOUS VERROU, AVANT tout mouvement d'argent : « garder » a pu passer entre-temps.
      const relue = await tx.challengePrime.findUnique({ where: { id } });
      if (!relue || relue.statut !== "a_reprendre") return { fin: refus("deja_decidee") };
      await verrouDesVentes(tx, relue.apporteurId);
      const maintenant = new Date();
      const annulationLe = relue.majAt; // jour où le constat a écrit « à reprendre »
      const lignes = await commissionsDeLaPrime(tx, relue);
      const acquises: typeof lignes = [];
      const aReprendre: typeof lignes = [];
      for (const l of lignes) {
        const acquise = l.commission.statut === "versee" && !(await repriseLiee(tx, l.commission));
        (acquise ? acquises : aReprendre).push(l);
      }
      if (acquises.length > 0 && aReprendre.length === 0) return { fin: refus("prime_acquise") };
      // Un lot commandé et pas encore réglé serait donné sans rien reprendre : la commande d'abord.
      const lotCommande = await tx.challengeRemiseLot.findFirst({
        where: { primeId: id, statut: "commande" },
        select: { id: true },
      });
      if (lotCommande && aReprendre.some((l) => l.commission.id === relue.commissionId))
        return { fin: refus("lot_commande") };
      const argents: Argent[] = [];
      let factureRetiree = false;
      for (const l of aReprendre) {
        const r = await reprendreCommission(tx, l.commission, {
          motif: m,
          annulationLe,
          maintenant,
          adminId: s.adminId,
          prevenir: true,
        });
        if ("fin" in r) return { fin: r.fin };
        argents.push(r.argent);
        if (r.factureRetiree) factureRetiree = true;
      }
      // Les versements d'abord, le montant de la prime ensuite : elle ne passe jamais sous ce qui est versé.
      await retirerComplements(tx, relue, maintenant);
      await marquerVersementsRepris(
        tx,
        relue,
        aReprendre.map((l) => l.versementId),
      );
      const gardeCents = acquises.reduce((n, l) => n + l.montantCents, 0);
      if (acquises.length > 0) await suivreEtatDesVersements(tx, relue, "a_reprendre", "validee");
      const maj = await tx.challengePrime.updateMany({
        where: { id, statut: "a_reprendre" },
        data: {
          ...(acquises.length > 0
            ? {
                statut: "validee",
                ...(aDesVersements(relue)
                  ? {
                      montantHtCents: gardeCents,
                      palierRang: Math.max(...acquises.map((l) => l.palierRang ?? 1)),
                    }
                  : {}),
              }
            : { statut: "reprise" }),
          motif: motifGardantLaMarque(relue.motif, m),
          decideePar: s.adminId,
          decideeAt: maintenant,
        },
      });
      if (maj.count !== 1) return { fin: refus("deja_decidee") };
      // Reprise décidée : ces lignes ne sont plus « à ramener », même si le compte remonte ensuite.
      if (aDesVersements(relue))
        await tx.commissionApporteur.updateMany({
          where: {
            id: {
              in: aReprendre
                .map((l) => l.commission)
                .filter((x) => (x.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_NIVEAU_A_VERIFIER))
                .map((x) => x.id),
            },
          },
          data: { litigeDepuis: null, litigeMotif: null },
        });
      // Un lot pas encore commandé ne se commandera plus : il est refusé avec le motif de la reprise.
      await tx.challengeRemiseLot.updateMany({
        where: { primeId: id, statut: "lot_a_commander" },
        data: { statut: "refuse", motif: m, modifiePar: s.adminId },
      });
      return {
        commissionId: relue.commissionId,
        argent: argents[0] ?? ("rien" as Argent),
        ...(lignes.length > 1
          ? {
              commissions: aReprendre.map((l, i) => ({
                commissionId: l.commission.id,
                argent: argents[i],
              })),
              gardeCents,
            }
          : {}),
        statut: acquises.length > 0 ? "validee" : "reprise",
        ...(factureRetiree ? { factureRetiree: true as const } : {}),
      };
    });
    if ("fin" in decision) return decision.fin;
    await tracer("challenge_prime.reprise", id, s.adminId, { ...decision, motif: m });
    return "factureRetiree" in decision ? { ok: true, factureRetiree: true } : { ok: true };
  } catch (err) {
    if (err instanceof PrixMinimumNonRegle) return refus("prix_minimum");
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-reprise" },
    });
    return refus("technique");
  }
}

/**
 * Garde une prime `a_reprendre` : le dirigeant décide qu'elle reste due. Motif obligatoire ; le gel
 * automatique de la commission est levé ; le constat ne la repassera plus à reprendre.
 */
export async function garderPrime(id: string, motif: string): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!UUID.test(id)) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  try {
    const prime = await prisma.challengePrime.findUnique({ where: { id } });
    if (!prime) return refus("inconnu");
    if (prime.statut !== "a_reprendre") return refus("deja_decidee");
    const maintenant = new Date();
    const complet = `${PREFIXE_MOTIF_REPRISE_ABANDONNEE} ${m}`.slice(0, 300);
    const decision = await sousVerrouPrime(id, async (tx) => {
      // Relue SOUS VERROU : si « confirmer la reprise » est passé avant, la commission est déjà
      // annulée ou retenue, et rien ne doit être levé ni gardé.
      const relue = await tx.challengePrime.findUnique({ where: { id } });
      if (!relue || relue.statut !== "a_reprendre") return { fin: refus("deja_decidee") };
      await verrouDesVentes(tx, relue.apporteurId);
      // L'argent a pu bouger avant (échec partiel d'une confirmation : commission annulée, retenue
      // ou reprise, prime restée « à reprendre ») : on ne garde alors RIEN, on le dit clairement.
      for (const { commission } of await commissionsDeLaPrime(tx, relue)) {
        const perdue =
          STATUTS_COMMISSION_ETEINTE.includes(commission.statut) ||
          (commission.statut === "versee" && (await repriseLiee(tx, commission)) !== null);
        if (perdue) return { fin: refus("commission_non_gardable") };
      }
      // Le gel est levé d'abord : une prime gardée dont la commission resterait gelée ne serait plus
      // reprise par aucun passage.
      await leverGelPrime(relue, maintenant, PREFIXES_GEL_RECOMPTE);
      await suivreEtatDesVersements(tx, relue, "a_reprendre", "validee");
      const maj = await tx.challengePrime.updateMany({
        where: { id, statut: "a_reprendre" },
        data: {
          statut: "validee",
          motif: motifGardantLaMarque(relue.motif, complet),
          decideePar: s.adminId,
          decideeAt: maintenant,
        },
      });
      return { fin: maj.count === 1 ? ({ ok: true } as const) : refus("deja_decidee") };
    });
    if (!decision.fin.ok) return decision.fin;
    await tracer("challenge_prime.gardee", id, s.adminId, { statut: "validee", motif: complet });
    return { ok: true };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-garder" },
    });
    return refus("technique");
  }
}

/**
 * Reprend une prime dont le virement est fait : pour FRAUDE seulement, geste humain motivé du super
 * administrateur, tracé. TOUTES ses commissions suivent, virées ou non. Aucun recompte : une prime acquise
 * ne change d'état que par ce geste.
 */
export async function reprendrePrimePourFraude(id: string, motif: string): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!UUID.test(id)) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  const complet = `[fraude] ${m}`.slice(0, 300);
  try {
    const decision = await sousVerrouPrime(id, async (tx) => {
      const relue = await tx.challengePrime.findUnique({ where: { id } });
      if (!relue) return { fin: refus("inconnu") };
      await verrouDesVentes(tx, relue.apporteurId);
      if (relue.statut !== "validee" && relue.statut !== "a_reprendre")
        return { fin: refus("deja_decidee") };
      const lignes = await commissionsDeLaPrime(tx, relue);
      if (!lignes.some((l) => l.commission.statut === "versee"))
        return { fin: refus("pas_versee") };
      const maintenant = new Date();
      const annulationLe = relue.statut === "a_reprendre" ? relue.majAt : maintenant;
      for (const l of lignes) {
        // L'e-mail de reprise parle d'un avoir du client : faux pour une fraude, il ne part pas.
        const r = await reprendreCommission(tx, l.commission, {
          motif: complet,
          annulationLe,
          maintenant,
          adminId: s.adminId,
          prevenir: false,
        });
        if ("fin" in r) return { fin: r.fin };
      }
      await retirerComplements(tx, relue, maintenant);
      await marquerVersementsRepris(
        tx,
        relue,
        lignes.map((l) => l.versementId),
      );
      const maj = await tx.challengePrime.updateMany({
        where: { id, statut: relue.statut },
        data: { statut: "reprise", motif: complet, decideePar: s.adminId, decideeAt: maintenant },
      });
      if (maj.count !== 1) return { fin: refus("deja_decidee") };
      return {
        commissionId: relue.commissionId,
        ...(lignes.length > 1 ? { commissions: lignes.map((l) => l.commission.id) } : {}),
      };
    });
    if ("fin" in decision) return decision.fin;
    await tracer("challenge_prime.reprise_fraude", id, s.adminId, {
      statut: "reprise",
      motif: complet,
      ...decision,
    });
    return { ok: true };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-reprise-fraude" },
    });
    return refus("technique");
  }
}

export async function reprendrePrimePourFraudeAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await reprendrePrimePourFraude(texte(fd, "id"), texte(fd, "motif"));
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=fraude`);
}

export async function confirmerReprisePrimeAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await confirmerReprisePrime(texte(fd, "id"), texte(fd, "motif"));
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(
    `${primesListe(challengeId)}?retour=${r.factureRetiree ? "reprise_facture" : "reprise"}`,
  );
}

export async function garderPrimeAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await garderPrime(texte(fd, "id"), texte(fd, "motif"));
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=gardee`);
}

// ── Corriger une prime avant son versement (lot 5-D12). Réglage des paliers éteint : aucun effet. ──

const CODES_CORRECTION = [
  "erreur_calcul",
  "journee_mal_comptee",
  "reglage_errone",
  "autre",
] as const;
/** Borne de saisie seulement : la colonne est un entier de 32 bits. */
const MONTANT_MAX_CENTS = 2_000_000_000;

/** Une personne a compté la Journée : seul le rapport daté n'est plus exigé, jamais le reste. */
function leveParUnePersonne<C extends string>(p: { forcee?: boolean }, code: C | null): C | null {
  return p.forcee && (code === "rapport_non_date" || code === "attente_rapport") ? null : code;
}

/** Ce qui a été décidé à la main pour cette personne, en une ligne comparable. */
async function empreinteDecisions(
  db: Pick<Tx, "challengeDecisionJournee">,
  challengeId: string,
  apporteurId: string,
): Promise<string> {
  const l = await db.challengeDecisionJournee.findMany({
    where: { challengeId, apporteurId },
    select: { id: true, decision: true, journees: true, annuleeLe: true },
  });
  return l
    .map((d) => `${d.id}:${d.decision}:${d.journees ?? ""}:${d.annuleeLe?.toISOString() ?? ""}`)
    .sort()
    .join("|");
}

/**
 * Une pièce ou un virement existe-t-il ? Autofacture, facture attendue de la personne sur une prime
 * validée (elle a pu l'envoyer hors de l'outil), virement, lot commandé ou remis.
 */
async function pieceDeLaPrime(
  tx: Tx,
  prime: Parameters<typeof commissionsDeLaPrime>[1],
): Promise<CodeErreurPrime | null> {
  const lignes = await commissionsDeLaPrime(tx, prime);
  if (lignes.some((l) => l.commission.statut === "versee")) return "prime_acquise";
  const vivantes = lignes.filter((l) => !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut));
  // Le gel « à reprendre » posé par le constat ne doit pas empêcher de retirer la décision qui l'a causé.
  if (
    vivantes.some(
      (l) =>
        !!l.commission.litigeDepuis &&
        !(l.commission.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_PRIME_A_REPRENDRE),
    )
  )
    return "litige";
  if (
    lignes.some((l) => !!l.commission.autofactureNumero) ||
    vivantes.some(
      (l) =>
        l.commission.statut === "retenue" ||
        l.commission.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR,
    )
  )
    return "piece_existante";
  const lot = await tx.challengeRemiseLot.findFirst({
    where: { primeId: prime.id, statut: { in: ["commande", "remis"] } },
    select: { id: true },
  });
  return lot ? "piece_existante" : null;
}

/** L'alerte du plafond annuel : elle avertit la console, ne refuse et ne réduit jamais rien. */
async function alerterPlafond(
  prime: { id: string; apporteurId: string; atteintLe: Date },
  montantCents: number,
): Promise<boolean> {
  try {
    const plafond = (await lireReglagesChallenges()).plafond_annuel_cents.valeur;
    if (typeof plafond !== "number") return false;
    const annee = prime.atteintLe.getUTCFullYear();
    const autres = await prisma.challengePrime.findMany({
      where: {
        apporteurId: prime.apporteurId,
        id: { not: prime.id },
        statut: "validee",
        atteintLe: {
          gte: new Date(Date.UTC(annee, 0, 1)),
          lte: new Date(Date.UTC(annee, 11, 31)),
        },
      },
      select: { montantCorrigeHtCents: true, montantHtCents: true, challengeId: true },
    });
    const sansMontant = autres.filter((p) => p.montantHtCents === null);
    const challenges = sansMontant.length
      ? await prisma.challengeApporteur.findMany({
          where: { id: { in: sansMontant.map((p) => p.challengeId) } },
          select: { id: true, primeHtCents: true },
        })
      : [];
    const dejaValideCents = autres.reduce(
      (n, p) =>
        n +
        (p.montantCorrigeHtCents ??
          p.montantHtCents ??
          challenges.find((c) => c.id === p.challengeId)?.primeHtCents ??
          0),
      0,
    );
    const message = alertePlafondAnnuel({
      dejaValideCents,
      primeCents: montantCents,
      plafondCents: plafond,
    });
    if (!message) return false;
    await alerteInterne({
      jobId: `challenge-plafond-annuel-${prime.id}-${montantCents}`,
      code: "challenge_plafond_annuel",
      titre: "Prime de challenge : plafond annuel dépassé",
      message,
      cibleType: "challenge_prime",
      cibleId: prime.id,
      niveau: "critique",
      maintenant: new Date(),
    });
    return true;
  } catch (err) {
    // La correction est écrite : l'alerte manquée se voit dans le suivi des erreurs.
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-plafond" },
    });
    return false;
  }
}

export type ResultatCorrection =
  { ok: true; plafondDepasse: boolean } | { ok: false; code: CodeErreurPrime; message: string };

/**
 * Corrige le montant TOTAL d'une prime, tant qu'aucune pièce ni aucun virement n'existe. À valider : la
 * validation paiera ce montant, avec tous ses contrôles. Validée : il ne peut que baisser. L'ancien
 * montant, l'auteur, la date et le motif restent dans l'historique, en ajout seul.
 */
export async function corrigerMontantPrime(
  id: string,
  montantCents: number,
  code: string,
  motif: string,
): Promise<ResultatCorrection> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!challengesPaliersActifs()) return refus("eteint");
  if (!UUID.test(id)) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  if (
    !Number.isInteger(montantCents) ||
    montantCents < 1 ||
    montantCents > MONTANT_MAX_CENTS ||
    !(CODES_CORRECTION as readonly string[]).includes(code)
  )
    return refus("montant_invalide");
  try {
    const decision = await sousVerrouPrime(id, async (tx) => {
      const prime = await tx.challengePrime.findUnique({ where: { id } });
      if (!prime) return { fin: refus("inconnu") };
      await verrouDesVentes(tx, prime.apporteurId);
      if (prime.statut !== "a_valider" && prime.statut !== "validee")
        return { fin: refus("deja_decidee") };
      if ((prime.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD))
        return { fin: refus("deja_decidee") };
      const piece = await pieceDeLaPrime(tx, prime);
      if (piece) return { fin: refus(piece) };

      const maintenant = new Date();
      const challenge = await tx.challengeApporteur.findUnique({
        where: { id: prime.challengeId },
        select: { primeHtCents: true },
      });
      const lignes =
        prime.statut === "validee"
          ? (await commissionsDeLaPrime(tx, prime)).filter(
              (l) => !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut),
            )
          : [];
      const avantCents =
        prime.statut === "validee"
          ? lignes.reduce((n, l) => n + (l.commission.montantCents ?? 0), 0)
          : (prime.montantCorrigeHtCents ?? prime.montantHtCents ?? challenge?.primeHtCents ?? 0);
      if (montantCents === avantCents) return { fin: refus("montant_identique") };
      if (prime.statut === "validee") {
        if (montantCents > avantCents) return { fin: refus("hausse_validee") };
        // Du complément le plus haut vers la première commission ; le versement AVANT la prime.
        let trop = avantCents - montantCents;
        for (const l of [...lignes].reverse()) {
          if (trop <= 0) break;
          const montant = l.commission.montantCents ?? 0;
          const apres = Math.max(0, montant - trop);
          const u = await tx.commissionApporteur.updateMany({
            where: {
              id: l.commission.id,
              autofactureNumero: null,
              montantCents: montant,
              statut: { notIn: ["versee", "annulee", "reprise", "retenue"] },
            },
            data: apres === 0 ? { statut: "annulee" } : { montantCents: apres },
          });
          // La ligne a bougé entre la lecture et l'écriture : tout est annulé.
          if (u.count !== 1) throw new Error("prime : commission changée pendant la correction");
          trop -= montant - apres;
          if (l.versementId)
            await tx.challengePrimeVersement.updateMany({
              where: { id: l.versementId },
              data:
                apres === 0
                  ? { statut: "reprise", motif: MOTIF_COMPLEMENT_RETIRE, decideeAt: maintenant }
                  : { montantHtCents: apres },
            });
        }
      }
      await retirerComplements(tx, prime, maintenant);
      const u = await tx.challengePrime.updateMany({
        where: { id, statut: prime.statut },
        data: {
          montantHtCents: montantCents,
          montantCorrigeHtCents: montantCents,
          correctionCode: code,
          correctionMotif: m,
          corrigeePar: s.adminId,
          corrigeeAt: maintenant,
        },
      });
      if (u.count !== 1) throw new Error(MESSAGE_DEJA_DECIDEE);
      // Le motif libre n'est pas recopié : l'historique est ineffaçable.
      await tx.challengeHistorique.create({
        data: {
          objetType: "challenge_prime",
          objetId: id,
          avant: { montantHtCents: avantCents },
          apres: { montantHtCents: montantCents },
          auteur: s.adminId,
          motif: code,
        },
      });
      return { prime, avantCents };
    });
    if ("fin" in decision) return decision.fin!;
    await tracer("challenge_prime.montant_corrige", id, s.adminId, {
      avant: { montantCents: decision.avantCents },
      apres: { montantCents },
      code,
    });
    return { ok: true, plafondDepasse: await alerterPlafond(decision.prime, montantCents) };
  } catch (err) {
    if (estDejaDecidee(err)) return refus("deja_decidee");
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-corriger" },
    });
    return refus("technique");
  }
}

/**
 * Retire la correction à la main, tant qu'aucune pièce ni aucun virement n'existe. La première commission
 * revient au montant du niveau déjà validé, les compléments vivants sont retirés, puis le constat relancé
 * propose à nouveau le complément, avec ses contrôles : rien n'est versé ici.
 */
export async function retirerCorrection(id: string, motif: string): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!challengesPaliersActifs()) return refus("eteint");
  if (!UUID.test(id)) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  try {
    const vue = await prisma.challengePrime.findUnique({ where: { id } });
    if (!vue) return refus("inconnu");
    const challenge = await prisma.challengeApporteur.findUnique({
      where: { id: vue.challengeId },
    });
    if (!challenge) return refus("inconnu");
    // Prime de présentation : un seul montant, et les Journées de la personne PRÉSENTÉE.
    const unSeul: Palier = {
      marche: 1,
      seuil: challenge.seuil,
      montantHtCents: challenge.primeHtCents,
    };
    const paliers = vue.presenteId
      ? [unSeul]
      : (
          await lirePaliers([
            {
              id: challenge.id,
              version: challenge.version ?? null,
              niveau: challenge.niveau ?? null,
              seuil: challenge.seuil,
              primeHtCents: challenge.primeHtCents,
            },
          ])
        ).get(challenge.id);
    if (!paliers) return refus("source");
    const signataire = await prisma.apporteurReseau.findUnique({
      where: { id: vue.apporteurId },
      select: { signatureApporteur: true, signeParSocieteAt: true, resilieAt: true },
    });
    if (!signataire) return refus("inconnu");
    let atteint: Palier | undefined;
    // Les niveaux de CETTE personne ; une prime de présentation garde son seul montant.
    let lireSesNiveaux: (() => Promise<NiveauxLus>) | null = null;
    let personne: NiveauxLus | null = null;
    if (vue.presenteId)
      atteint = (await presentationEncoreDue(
        challenge,
        vue.presenteId,
        estPrimeRetablie(vue.motif),
      ))
        ? unSeul
        : undefined;
    else {
      const recompte = await recompterPrime(
        { ...challenge, seuil: paliers[0]!.seuil, ...propreALaPrime(vue) },
        vue.apporteurId,
        estPrimeRetablie(vue.motif),
      );
      lireSesNiveaux = () =>
        niveauxAuClic(challenge, paliers, vue.apporteurId, vue, recompte.nbJournees);
      personne = await lireSesNiveaux();
      atteint = paliersCouverts(personne.pourVerser, recompte.preuves, signataire).at(-1)?.palier;
    }
    const aVerser = personne?.pourVerser ?? paliers;
    if (aVerser.length === 0) return refusComprise(personne);
    // Rang absent de ses niveaux : le plus haut présent EN DESSOUS, jamais le montant du premier niveau.
    const niveauDuRang = (rang: number | null | undefined): Palier | undefined =>
      rang === null || rang === undefined
        ? undefined
        : (aVerser.filter((p) => p.marche <= rang).at(-1) ?? aVerser[0]);
    const montantDuRang = (rang: number | null | undefined): number =>
      niveauDuRang(rang)?.montantHtCents ?? challenge.primeHtCents;
    if (vue.statut === "validee" && !atteint) return refus("sous_seuil");
    // Lue avant le verrou : la vigilance regarde la première commission à son montant rétabli, plafonné au
    // niveau encore atteint, comme la somme écrite plus bas.
    const vigilance = vue.commissionId
      ? await statutApresVigilance(
          vue.apporteurId,
          Math.min(montantDuRang(vue.palierRang), atteint?.montantHtCents ?? Infinity),
          new Date(),
          vue.commissionId,
        )
      : null;

    const decision = await sousVerrouPrime(id, async (tx) => {
      const prime = await tx.challengePrime.findUnique({ where: { id } });
      if (!prime) return { fin: refus("inconnu") };
      if (prime.statut !== "a_valider" && prime.statut !== "validee")
        return { fin: refus("deja_decidee") };
      if ((prime.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD))
        return { fin: refus("deja_decidee") };
      const corrige = prime.montantCorrigeHtCents ?? null;
      if (corrige === null) return { fin: refus("aucune_correction") };
      await verrouDesVentes(tx, prime.apporteurId);
      if (lireSesNiveaux && (await primeCompriseDeplacee(personne, lireSesNiveaux)))
        return { fin: refus("somme_changee") };
      const piece = await pieceDeLaPrime(tx, prime);
      if (piece) return { fin: refus(piece) };

      const maintenant = new Date();
      let rang = prime.palierRang ?? null;
      let avantCents = corrige;
      let premiere: Awaited<ReturnType<typeof commissionsDeLaPrime>>[number] | null = null;
      if (prime.statut === "validee") {
        await rangerVersementsAnnules(tx, prime);
        const lignes = (await commissionsDeLaPrime(tx, prime)).filter(
          (l) => !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut),
        );
        premiere = lignes.find((l) => l.commission.id === prime.commissionId) ?? null;
        if (!premiere) return { fin: refus("commission_non_gardable") };
        avantCents = lignes.reduce((n, l) => n + (l.commission.montantCents ?? 0), 0);
        rang = premiere.palierRang ?? rang;
        // Les compléments d'abord : la base refuse un total de versements au-dessus de la prime.
        for (const l of lignes) {
          if (l.commission.id === premiere.commission.id) continue;
          const u = await tx.commissionApporteur.updateMany({
            where: {
              id: l.commission.id,
              autofactureNumero: null,
              statut: { notIn: ["versee", "annulee", "reprise", "retenue"] },
            },
            data: { statut: "annulee" },
          });
          if (u.count !== 1) throw new Error("prime : commission changée pendant la correction");
          if (l.versementId)
            await tx.challengePrimeVersement.updateMany({
              where: { id: l.versementId },
              data: { statut: "reprise", motif: MOTIF_COMPLEMENT_RETIRE, decideeAt: maintenant },
            });
        }
      }
      // Jamais plus que le niveau encore atteint : sinon une panne du constat laisserait la somme trop haute.
      if (premiere && atteint && atteint.montantHtCents < montantDuRang(rang))
        rang = atteint.marche;
      rang = niveauDuRang(rang)?.marche ?? rang;
      const cible = montantDuRang(rang);
      const marcheLibre =
        rang !== null &&
        (await tx.challengePrimeVersement.count({ where: { primeId: id, palierRang: rang } })) ===
          0;
      await retirerComplements(tx, prime, maintenant);
      // La prime avant sa première somme : une hausse ne passerait pas dans l'autre ordre.
      const u = await tx.challengePrime.updateMany({
        where: { id, statut: prime.statut },
        data: {
          montantHtCents: cible,
          ...(rang === null ? {} : { palierRang: rang }),
          montantCorrigeHtCents: null,
          correctionCode: null,
          correctionMotif: null,
          corrigeePar: null,
          corrigeeAt: null,
        },
      });
      if (u.count !== 1) throw new Error(MESSAGE_DEJA_DECIDEE);
      if (premiere) {
        const c = await tx.commissionApporteur.updateMany({
          where: {
            id: premiere.commission.id,
            autofactureNumero: null,
            montantCents: premiere.commission.montantCents,
            statut: { notIn: ["versee", "annulee", "reprise", "retenue"] },
          },
          data: {
            montantCents: cible,
            ...(premiere.commission.statut === "due" && vigilance?.statut === "en_attente_vigilance"
              ? { statut: vigilance.statut }
              : {}),
          },
        });
        if (c.count !== 1) throw new Error("prime : commission changée pendant la correction");
        if (premiere.versementId)
          await tx.challengePrimeVersement.updateMany({
            where: { id: premiere.versementId },
            data: { montantHtCents: cible, ...(marcheLibre ? { palierRang: rang! } : {}) },
          });
      }
      await tx.challengeHistorique.create({
        data: {
          objetType: "challenge_prime",
          objetId: id,
          avant: { montantHtCents: avantCents },
          apres: { montantHtCents: cible },
          auteur: s.adminId,
          motif: "correction_retiree",
        },
      });
      return { prime, avantCents, cible };
    });
    if ("fin" in decision) return decision.fin!;
    await tracer("challenge_prime.correction_retiree", id, s.adminId, {
      avant: { montantCents: decision.avantCents },
      apres: { montantCents: decision.cible },
      motif: m,
    });
    if (vigilance?.demander && decision.cible > decision.avantCents) {
      try {
        await demanderVigilance(decision.prime.apporteurId, "premiere");
      } catch (err) {
        Sentry.captureException(erreurNeutre(err, "apporteurs"), {
          tags: { action: "apporteurs-prime-vigilance" },
        });
      }
    }
    const { interrompu } = await constaterChallengesAvecEtat(new Date(), {
      challengeId: challenge.id,
    });
    return interrompu ? refus("correction_sans_constat") : { ok: true };
  } catch (err) {
    if (estDejaDecidee(err)) return refus("deja_decidee");
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-retirer-correction" },
    });
    return refus("technique");
  }
}

export type GesteJournee = "compter" | "ecarter" | "retirer";

/**
 * `effet` : la décision est écrite, mais elle ne change rien de ce qu'on attendait, ou la prime reste
 * refusée et demande un geste de plus.
 */
export type ResultatJournee =
  | { ok: true; effet?: "sans_prime" | "non_comptee" | "reste_refusee" }
  | { ok: false; code: CodeErreurPrime; message: string };

/**
 * Compte, écarte, ou rend à la règle ordinaire une Journée d'un apporteur pour un challenge, avec motif.
 * Rien n'est calculé ici : le constat est relancé et recalcule la prime par son chemin habituel.
 */
export async function deciderJournee(e: {
  challengeId: string;
  apporteurId: string;
  numeroFacture: string;
  geste: string;
  journees?: number | null;
  motif: string;
}): Promise<ResultatJournee> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!challengesPaliersActifs()) return refus("eteint");
  const { challengeId, apporteurId } = e;
  if (!UUID.test(challengeId) || !UUID.test(apporteurId)) return refus("inconnu");
  const m = motifValide(e.motif);
  if (!m) return refus("motif");
  const geste = e.geste;
  const journees = e.journees ?? null;
  if (
    (geste !== "compter" && geste !== "ecarter" && geste !== "retirer") ||
    (journees !== null && (!Number.isInteger(journees) || journees < 1 || journees > 1000))
  )
    return refus("inconnu");
  const numero = e.numeroFacture.trim();
  if (!numero || numero.length > 80) return refus("facture_inconnue");
  try {
    const challenge = await prisma.challengeApporteur.findUnique({ where: { id: challengeId } });
    if (!challenge || challenge.niveau === "cooptation") return refus("inconnu");
    // La facture doit porter (elle ou sa commande) une commission de CET apporteur.
    const citees = await prisma.factureFormation.findMany({
      where: { numero },
      select: { id: true, devisId: true },
    });
    const devisIds = citees.map((f) => f.devisId).filter((d): d is string => !!d);
    const commande = devisIds.length
      ? await prisma.factureFormation.findMany({
          where: { devisId: { in: devisIds } },
          select: { id: true },
        })
      : [];
    const commission = await prisma.commissionApporteur.findFirst({
      where: {
        apporteurId,
        parrainage: false,
        factureId: { in: [...citees, ...commande].map((f) => f.id) },
      },
      select: { factureId: true },
    });
    if (!commission) return refus("facture_inconnue");
    const factureId = commission.factureId;
    const primeDe = (db: Tx | typeof prisma) =>
      db.challengePrime.findFirst({ where: { challengeId, apporteurId, presenteId: null } });
    const vue = await primeDe(prisma);

    const fait = await sousVerrouPrime(vue?.id ?? `${challengeId}:${apporteurId}`, async (tx) => {
      await verrouDesVentes(tx, apporteurId);
      const prime = await primeDe(tx);
      // Prime apparue entre-temps : le verrou n'est pas le sien, on recommence.
      if (prime && prime.id !== vue?.id) return "technique" as const;
      if (prime) {
        if (prime.statut === "reprise" || (prime.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD))
          return "deja_decidee" as const;
        const piece = await pieceDeLaPrime(tx, prime);
        if (piece) return piece;
      }
      const cle = { challengeId, apporteurId, factureId };
      const avant = await tx.challengeDecisionJournee.findFirst({
        where: cle,
        select: { id: true, decision: true, journees: true, annuleeLe: true },
      });
      const enVigueur = avant && !avant.annuleeLe ? avant : null;
      const maintenant = new Date();
      if (geste === "retirer") {
        if (!enVigueur) return "aucune_decision" as const;
        await tx.challengeDecisionJournee.updateMany({
          where: { id: enVigueur.id, annuleeLe: null },
          data: { annuleeLe: maintenant },
        });
      } else {
        if (
          enVigueur &&
          enVigueur.decision === geste &&
          (geste === "compter" || (enVigueur.journees ?? null) === journees)
        )
          return "decision_identique" as const;
        const donnees = {
          decision: geste,
          journees: geste === "ecarter" ? journees : null,
          motif: m,
          decideePar: s.adminId,
          decideeAt: maintenant,
          annuleeLe: null,
        };
        if (avant)
          await tx.challengeDecisionJournee.updateMany({ where: { id: avant.id }, data: donnees });
        else await tx.challengeDecisionJournee.create({ data: { ...cle, ...donnees } });
      }
      await tx.challengeHistorique.create({
        data: {
          objetType: "challenge_journee",
          objetId: factureId,
          avant: enVigueur
            ? { decision: enVigueur.decision, journees: enVigueur.journees }
            : { decision: null },
          apres:
            geste === "retirer"
              ? { decision: null, challengeId }
              : { decision: geste, journees: geste === "ecarter" ? journees : null, challengeId },
          auteur: s.adminId,
          motif: geste,
        },
      });
      return null;
    });
    if (fait) return refus(fait);
    if (vue)
      await tracer("challenge_prime.journee_decidee", vue.id, s.adminId, {
        geste,
        factureId,
        journees,
        motif: m,
      });
    const { interrompu } = await constaterChallengesAvecEtat(new Date(), { challengeId });
    if (interrompu) return refus("decision_sans_constat");
    if (geste === "ecarter") return { ok: true };
    const apres = await primeDe(prisma);
    if (!apres) return { ok: true, effet: "sans_prime" };
    if (geste === "compter") {
      try {
        const recompte = await recompterPrime(
          { ...challenge, ...propreALaPrime(apres) },
          apporteurId,
          estPrimeRetablie(apres.motif),
        );
        if (
          !recompte.preuves.some((p) => p.factureId === factureId || p.factureCleId === factureId)
        )
          return { ok: true, effet: "non_comptee" };
      } catch (err) {
        // La décision est écrite : seule la précision du message manque.
        Sentry.captureException(erreurNeutre(err, "apporteurs"), {
          tags: { action: "apporteurs-prime-journee-effet" },
        });
      }
    }
    // Fenêtre de création fermée : le constat ne rouvre plus une prime refusée.
    return apres.statut === "refusee" ? { ok: true, effet: "reste_refusee" } : { ok: true };
  } catch (err) {
    if (estDejaDecidee(err)) return refus("deja_decidee");
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-journee" },
    });
    return refus("technique");
  }
}

/** « 150 » ou « 150,50 » → centimes ; sinon `NaN` (refusé par le geste). */
const centimesSaisis = (t: string): number => {
  const m = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(t.replace(/\s/g, ""));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : Number.NaN;
};

export async function corrigerMontantPrimeAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await corrigerMontantPrime(
    texte(fd, "id"),
    centimesSaisis(texte(fd, "montant")),
    texte(fd, "code"),
    texte(fd, "motif"),
  );
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(
    `${primesListe(challengeId)}?retour=${r.plafondDepasse ? "corrigee_plafond" : "corrigee"}`,
  );
}

export async function deciderJourneeAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const n = texte(fd, "journees").trim();
  const r = await deciderJournee({
    challengeId,
    apporteurId: texte(fd, "apporteurId"),
    numeroFacture: texte(fd, "facture"),
    geste: texte(fd, "geste"),
    journees: n === "" ? null : Number(n),
    motif: texte(fd, "motif"),
  });
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  const effet = r.effet ? `_${r.effet}` : "";
  redirect(`${primesListe(challengeId)}?retour=journee${effet}`);
}

export async function retirerCorrectionAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await retirerCorrection(texte(fd, "id"), texte(fd, "motif"));
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=correction_retiree`);
}

export async function retablirPrimeAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await retablirPrime(
    texte(fd, "id"),
    texte(fd, "motif"),
    texte(fd, "versement") || null,
    texte(fd, "avoir") === "on",
  );
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=retablie`);
}

export async function ramenerAuNiveauAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await ramenerAuNiveau(texte(fd, "id"), texte(fd, "motif"));
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=ramenee`);
}

// ── Lot 5-D5 : prime créée à la main, et amélioration pour tous ───────────────────────────────

/**
 * Prime exceptionnelle créée à la main sur pièces (numéros de facture), par le super administrateur.
 * Elle naît « à valider » : la validation reste à faire, avec tous ses contrôles. Rien n'est versé ici.
 * Le constat ne la recalcule jamais.
 */
export async function creerPrimeManuelle(
  challengeId: string,
  apporteurId: string,
  numeros: readonly string[],
  motif: string,
): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!challengesPaliersActifs()) return refus("eteint");
  if (!UUID.test(challengeId) || !UUID.test(apporteurId)) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  const pieces = [...new Set(numeros.map((n) => n.trim()).filter(Boolean))];
  if (pieces.length === 0) return refus("pieces");
  try {
    const challenge = await prisma.challengeApporteur.findUnique({ where: { id: challengeId } });
    if (!challenge || !["publie", "archive"].includes(challenge.statut)) return refus("inconnu");
    // Une présentation ne se prouve pas par des Journées IA.
    if (challenge.niveau === "cooptation") return refus("pieces");
    const apporteur = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { id: true },
    });
    if (!apporteur || (await idsDossiersEssai([apporteurId])).has(apporteurId))
      return refus("inconnu");
    // Réservé : sans période (« Premiers pas » pas fini), aucune prime, même à la main.
    if (challenge.reserveApresId && !(await periodeDeLaPersonne(challengeId, apporteurId)))
      return refus("pieces");
    const paliers = (
      await lirePaliers([
        {
          id: challenge.id,
          version: challenge.version ?? null,
          niveau: challenge.niveau ?? null,
          seuil: challenge.seuil,
          primeHtCents: challenge.primeHtCents,
        },
      ])
    ).get(challenge.id);
    if (!paliers) return refus("source");
    const aNiveaux = challenge.version != null || challenge.niveau != null || paliers.length > 1;
    if (aNiveaux && !niveauxPubliesIntacts(challenge, paliers)) return refus("niveaux_modifies");
    const tenues = enTexte(await journeesTenuesAilleurs(prisma, challenge, apporteurId));
    const recompte = await recompterPrime(
      { ...challenge, seuil: paliers[0]!.seuil, pieces },
      apporteurId,
    );
    const comptees = new Set(recompte.preuves.map((p) => p.numero));
    if (pieces.some((n) => !comptees.has(n))) return refus("pieces");
    const toutes = await recompterPrime({ ...challenge, seuil: paliers[0]!.seuil }, apporteurId);
    const nbJournees = Math.max(recompte.nbJournees, toutes.nbJournees);
    const lireSesNiveaux = () => niveauxAuClic(challenge, paliers, apporteurId, null, nbJournees);
    const personne = await lireSesNiveaux();
    // Attente ou illisible, et un niveau visé atteint : jamais créée au montant commun.
    if (personne.interditPour(recompte.nbJournees)) return refusComprise(personne);
    const du = palierDu(personne.pourVerser, recompte);
    if (!du) return refus("sous_seuil");
    // Une prime à la main ferme le constat de ce challenge pour cette personne : jamais pour moins que son dû.
    const automatique = palierDu(personne.pourVerser, toutes);
    if (automatique && automatique.palier.marche > du.palier.marche)
      return refus("pieces_manquantes");
    const debut = challenge.debutLe.toISOString().slice(0, 10);
    const fin = challenge.finLe.toISOString().slice(0, 10);
    const horsPeriode = recompte.preuves
      .filter((p) => p.jourFacture < debut || p.jourFacture > fin)
      .map((p) => p.numero);
    const id = randomUUID();
    const ecrit = await sousVerrouPrime(id, async (tx) => {
      await verrouDesVentes(tx, apporteurId);
      if (await tx.challengePrime.findFirst({ where: { challengeId, apporteurId } }))
        return "deja_decidee" as const;
      if (enTexte(await journeesTenuesAilleurs(tx, challenge, apporteurId)) !== tenues)
        return "technique" as const;
      if (await primeCompriseDeplacee(personne, lireSesNiveaux)) return "somme_changee" as const;
      await tx.challengePrime.create({
        data: {
          id,
          challengeId,
          apporteurId,
          statut: "a_valider",
          creeePar: s.adminId,
          motif: `[à la main] ${m}`.slice(0, 300),
          nbJournees: recompte.nbJournees,
          atteintLe: new Date(`${du.atteintLe}T00:00:00.000Z`),
          preuves: recompte.preuves as unknown as Prisma.InputJsonValue,
          palierRang: du.palier.marche,
          montantHtCents: du.palier.montantHtCents,
          versionReglement: challenge.version ?? 1,
          empreinteReglement: challenge.reglementSha256 ?? null,
        },
      });
      return null;
    });
    if (ecrit) return refus(ecrit);
    await tracer("challenge_prime.creee_a_la_main", id, s.adminId, {
      challengeId,
      apporteurId,
      motif: m,
      pieces,
      horsPeriode,
      nbJournees: recompte.nbJournees,
      palierRang: du.palier.marche,
    });
    return { ok: true };
  } catch (err) {
    if (estDejaDecidee(err)) return refus("deja_decidee");
    if (err instanceof PrixMinimumNonRegle) return refus("prix_minimum");
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-creer-a-la-main" },
    });
    return refus("technique");
  }
}

/**
 * « Amélioration pour tous » d'un challenge PUBLIÉ : ajouter des marches ou une fenêtre d'entrants,
 * compléter le règlement. Jamais une baisse ni un retrait. Nouvelle version, nouvelle empreinte.
 */
export async function appliquerAmelioration(
  challengeId: string,
  demande: DemandeAmelioration,
  motif: string,
): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!challengesPaliersActifs()) return refus("eteint");
  if (!UUID.test(challengeId)) return refus("inconnu");
  const m = motifValide(motif);
  if (!m) return refus("motif");
  try {
    const c = await prisma.challengeApporteur.findUnique({ where: { id: challengeId } });
    if (!c || c.statut !== "publie") return refus("inconnu");
    const lu = {
      id: c.id,
      version: c.version ?? null,
      niveau: c.niveau ?? null,
      seuil: c.seuil,
      primeHtCents: c.primeHtCents,
    };
    await rattraperPaliers([lu]);
    const paliers = (await lirePaliers([lu])).get(c.id);
    if (!paliers) return refus("source");
    const aNiveaux = c.version != null || c.niveau != null || paliers.length > 1;
    if (aNiveaux && !niveauxPubliesIntacts(c, paliers)) return refus("niveaux_modifies");
    // La plus haute marche déjà engagée : elle et celles d'en dessous ne bougent plus.
    const primes = await prisma.challengePrime.findMany({ where: { challengeId } });
    const versements = await prisma.challengePrimeVersement.findMany({
      where: { primeId: { in: primes.map((p) => p.id) } },
    });
    const engagee = Math.max(
      0,
      ...[...primes, ...versements]
        .filter((l) => ["validee", "a_reprendre"].includes(l.statut))
        .map((l) => l.palierRang ?? (paliers.length > 0 ? 1 : 0)),
    );
    const enJour = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
    const apres = verifierAmelioration(
      {
        paliers,
        reglement: c.reglement,
        finLe: enJour(c.finLe)!,
        entrantsDepuis: enJour(c.entrantsDepuis),
        entrantsJusquAu: enJour(c.entrantsJusquAu),
        dureeIndividuelleJours: c.dureeIndividuelleJours ?? null,
      },
      demande,
      engagee,
    );
    if (!apres.ok) return { ok: false, code: "amelioration", message: apres.erreur };
    if (
      niveauDe(c) === "demarrage" &&
      !(await phrasesPrimeCompriseValides(apres.reglement, apres.paliers))
    )
      return { ok: false, code: "amelioration", message: MESSAGE_PRIME_COMPRISE_ILLISIBLE };
    const mensuels =
      c.niveau === "demarrage"
        ? await prisma.challengeApporteur.findMany({
            where: { statut: "publie" },
            select: { niveau: true, debutLe: true, finLe: true, reserveApresId: true },
          })
        : [];
    const garde = gardePrimeComprise({
      niveau: c.niveau ?? null,
      avant: { reglement: c.reglement, paliers },
      apres: { reglement: apres.reglement, paliers: apres.paliers },
      moisRecouvrant: mensuels.some(
        (m) =>
          niveauDe(m) === "mensuel" &&
          !m.reserveApresId &&
          periodesSeChevauchent(
            { debutLe: enJour(m.debutLe)!, finLe: enJour(m.finLe)! },
            { debutLe: enJour(c.debutLe)!, finLe: enJour(c.finLe)! },
          ),
      ),
    });
    if (garde) return { ok: false, code: "amelioration", message: garde };
    const version = (c.version ?? 1) + 1;
    const premier = apres.paliers[0]!;
    // Les mêmes entrées qu'à la publication, niveaux compris : le constat et la validation les relisent.
    const regle = {
      titre: c.titre,
      debutLe: enJour(c.debutLe)!,
      finLe: enJour(c.finLe)!,
      paiementJusquAu: enJour(c.paiementJusquAu),
      produit: c.produit as ProduitChallenge,
      critere: c.critere as CritereChallenge,
      seuil: premier.seuil,
      primeHtCents: premier.montantHtCents,
      reglement: apres.reglement,
      affiche: afficheDepuisBase(c.affiche),
      produitsEligibles: c.produitsEligibles,
      reserveApresId: c.reserveApresId,
    };
    const empreinte = empreinteChallenge(regle, apres.paliers);
    const fait = await prisma.$transaction(async (tx) => {
      const u = await tx.challengeApporteur.updateMany({
        where: { id: challengeId, statut: "publie", version: c.version ?? null },
        data: {
          version,
          seuil: premier.seuil,
          primeHtCents: premier.montantHtCents,
          reglement: apres.reglement,
          reglementSha256: empreinte,
          ...(apres.entrantsDepuis && apres.entrantsJusquAu
            ? {
                entrantsDepuis: new Date(`${apres.entrantsDepuis}T00:00:00.000Z`),
                entrantsJusquAu: new Date(`${apres.entrantsJusquAu}T00:00:00.000Z`),
              }
            : {}),
        },
      });
      if (u.count !== 1) return false;
      await tx.challengePalier.createMany({
        data: apres.paliers.map((p) => ({
          challengeId,
          versionReglement: version,
          rang: p.marche,
          seuilJournees: p.seuil,
          montantHtCents: p.montantHtCents,
          libelle: `Palier ${p.marche}`,
        })),
      });
      return true;
    });
    if (!fait) return refus("deja_decidee");
    await tracer("challenge.amelioration", challengeId, s.adminId, {
      motif: m,
      version,
      avant: { paliers, version: c.version ?? 1, empreinte: c.reglementSha256 },
      apres: { paliers: apres.paliers, empreinte },
    });
    return { ok: true };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-amelioration" },
    });
    return refus("technique");
  }
}

// ── Les gestes d'écran des lots 5-D5 et 5-E1. Aucun texte libre ne passe par l'adresse. ──

/** Crée la prime « à valider » ; la validation reste un autre geste. */
export async function creerPrimeManuelleAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const r = await creerPrimeManuelle(
    challengeId,
    texte(fd, "apporteurId"),
    texte(fd, "factures").split(/[\n,;]+/),
    texte(fd, "motif"),
  );
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=creee_a_la_main`);
}

export async function appliquerAmeliorationAction(fd: FormData): Promise<void> {
  const challengeId = texte(fd, "challengeId");
  const fiche = UUID.test(challengeId)
    ? adminPath("fr", `apporteurs/challenges/${challengeId}`)
    : liste();
  // Le rôle avant toute lecture du formulaire : un rôle refusé n'apprend rien de la suite.
  const s = await sessionPrime();
  if (!s.ok) return redirect(`${fiche}?erreur=amelioration_impossible`);
  if (texte(fd, "confirmer") !== "oui") return redirect(`${fiche}?erreur=amelioration_refusee`);
  const seuils = fd.getAll("seuil").map(String);
  const montants = fd.getAll("montant").map(String);
  const paliers = seuils
    .map((t, i) => ({ t: t.trim(), m: (montants[i] ?? "").trim() }))
    .filter((l) => l.t !== "" || l.m !== "")
    .map((l) => ({ seuil: Number(l.t), montantHtCents: centimesSaisis(l.m) }));
  const r = await appliquerAmelioration(
    challengeId,
    {
      paliers,
      complement: texte(fd, "complement"),
      entrantsDepuis: texte(fd, "entrantsDepuis") || null,
      entrantsJusquAu: texte(fd, "entrantsJusquAu") || null,
    },
    texte(fd, "motif"),
  );
  if (!r.ok) {
    const code =
      r.message === MESSAGE_PRIME_COMPRISE_MANQUANTE
        ? "amelioration_prime_comprise"
        : r.message === MESSAGE_PRIME_COMPRISE_ILLISIBLE
          ? "amelioration_prime_comprise_illisible"
          : r.code === "amelioration"
            ? "amelioration_refusee"
            : "amelioration_impossible";
    return redirect(`${fiche}?erreur=${code}`);
  }
  revalidatePath(fiche);
  redirect(`${fiche}?retour=ameliore`);
}
