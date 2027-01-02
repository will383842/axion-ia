// Challenges d'apporteurs — les primes d'un challenge, à valider ou refuser par le dirigeant.
// Liste triée par NOM d'apporteur, jamais par nombre de journées. Aucun rang, aucune médaille,
// aucun « top » : chaque apporteur au seuil gagne la même prime.

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import {
  AccordsFacture,
  phraseAccordConsole,
  type LigneAccordFacture,
} from "@/components/admin/apporteurs/challenges/AccordsFacture";
import { CaseDuLot } from "@/components/admin/apporteurs/challenges/CaseDuLot";
import { CreerPrimeALaMain } from "@/components/admin/apporteurs/challenges/CreerPrimeALaMain";
import { PourquoiCeMontant } from "@/components/admin/apporteurs/challenges/PourquoiCeMontant";
import { SimulationPrimes } from "@/components/admin/apporteurs/challenges/SimulationPrimes";
import {
  FormulaireDuLot,
  RapportDuLot,
} from "@/components/admin/apporteurs/challenges/ValidationEnLot";
import { AdminBadge, AdminCard, AdminPageHeader, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { MESSAGE_REGISTRE_PRIME } from "@/features/apporteurs-reseau/message-registre-prime";
import { emailPrimeValideeActif } from "@/features/apporteurs-reseau/interrupteur-email-prime-validee";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { accordsDuChallenge } from "@/features/apporteurs-reseau/accord-facture-prime";
import { accordFacturePrimeActif } from "@/features/apporteurs-reseau/interrupteur-accord-facture-prime";
import { accordsManquants } from "@/features/apporteurs-reseau/acceptation-reglement";
import { accordRecuAction } from "@/features/apporteurs-reseau/actions-accord-recu";
import {
  confirmerReprisePrimeAction,
  corrigerMontantPrimeAction,
  deciderJourneeAction,
  garderPrimeAction,
  ramenerAuNiveauAction,
  refuserPrimeAction,
  relancerConstatAction,
  reprendrePrimePourFraudeAction,
  retablirPrimeAction,
  retirerCorrectionAction,
  validerPrime,
  validerPrimeAction,
} from "@/features/apporteurs-reseau/actions-primes-console";
import { precisionDeCooptation } from "@/features/apporteurs-reseau/precision-cooptation";
import { estCarteDeLAnnee } from "@/features/apporteurs-reseau/challenge-carte-annee";
import { lireChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import {
  lirePaliers,
  niveauDe,
  rangsVisesPar,
} from "@/features/apporteurs-reseau/challenge-paliers";
import { lirePrimeCompriseDe } from "@/features/apporteurs-reseau/challenge-prime-comprise";
import { lireVentes, recompterPrime } from "@/features/apporteurs-reseau/challenge-constat";
import { expliquerPrime } from "@/features/apporteurs-reseau/challenge-pourquoi";
import { simulerChallenge } from "@/features/apporteurs-reseau/challenge-simulation";
import { idsDossiersEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import {
  MESSAGE_CHALLENGE_FERME,
  MESSAGE_CONTRAT_ILLISIBLE,
} from "@/features/apporteurs-reseau/contrat-primes-reglement";
import {
  estPrimeCompriseLue,
  jourParisDe,
  lirePrimeComprise,
  montantEnLettres,
  PREFIXE_MOTIF_NIVEAU_A_VERIFIER,
} from "@/features/apporteurs-reseau/challenge-regles";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import {
  commissionsDeLaPrime,
  deMois,
  primeCompriseEnregistree,
  STATUTS_COMMISSION_ETEINTE,
} from "@/features/apporteurs-reseau/prime-challenge";
import { euros, versionContratSignee } from "@/features/apporteurs-reseau/regles";
import { voiesDesPrimes } from "@/features/apporteurs-reseau/primes-contrat-en-vigueur";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { VuePrimesDessin } from "./VuePrimesDessin";

export const metadata: Metadata = { title: "Primes du challenge | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const dateFr = (iso: string) => iso.split("-").reverse().join("/");

const LIBELLE_STATUT: Readonly<Record<string, string>> = {
  a_valider: "À valider",
  validee: "Validée",
  refusee: "Refusée",
  a_reprendre: "À reprendre",
  reprise: "Reprise",
};

const TON_STATUT: Readonly<Record<string, "neutral" | "warning" | "success" | "destructive">> = {
  a_valider: "warning",
  validee: "success",
  refusee: "destructive",
  a_reprendre: "warning",
  reprise: "neutral",
};

const MESSAGES_RETOUR: Readonly<Record<string, string>> = {
  accord_recu: "Accord reçu par e-mail enregistré.",
  accord_facture: "Accord enregistré : la facture partira au prochain passage.",
  accord_facture_retire: "Accord retiré : la personne doit envoyer sa facture.",
  validee:
    "Prime validée : elle part au prochain passage horaire. Sans mandat accepté, ou si l'entreprise a fermé, aucune autofacture ne part : demandez sa facture à la personne.",
  refusee: "Prime refusée.",
  reprise: "Reprise confirmée : la commission de la prime est reprise, l'apporteur est prévenu.",
  reprise_facture:
    "Reprise confirmée, facture retirée. Rien n'a été envoyé à la personne : prévenez-la et demandez-lui un avoir. Si la facture couvrait une autre prime, demandez-lui aussi une nouvelle facture.",
  gardee: "Prime gardée : la commission reprend son cours.",
  corrigee: "Montant corrigé. L'ancien montant reste dans l'historique.",
  corrigee_plafond:
    "Montant corrigé. Attention : le plafond annuel de cette personne est dépassé (voir les alertes). La prime n'est pas réduite.",
  journee: "Décision enregistrée, constat relancé.",
  journee_non_comptee:
    "Décision enregistrée, mais cette Journée ne compte toujours pas : période, paiement, prix minimum, achat par l'apporteur ou origine Axion.",
  journee_sans_prime:
    "Décision enregistrée et constat relancé, mais cette personne n'a aucune prime pour ce challenge : seuil non atteint, ou délai de création terminé.",
  journee_reste_refusee:
    "Décision enregistrée, constat relancé. La prime reste refusée : si le seuil est de nouveau atteint, cliquez sur « Rétablir ».",
  correction_retiree:
    "Correction retirée : la prime revient au montant du niveau validé, sans dépasser le niveau encore atteint. Un niveau plus haut atteint est proposé en complément ; s'il avait été refusé, cliquez sur « Rétablir le complément refusé ».",
  retablie: "Rétabli : de nouveau à valider. Rien n'est versé.",
  ramenee: "La ligne est ramenée au niveau atteint.",
  constat: "Constat relancé.",
  creee_a_la_main: "Prime créée « à valider ». Rien n'est versé : validez-la pour qu'elle parte.",
  lot: "Lot mis à jour.",
  fraude:
    "Prime reprise pour fraude : elle sera déduite. L'apporteur n'est PAS prévenu par l'outil : écrivez-lui.",
};

const CONTRAT_SANS_PRIMES =
  "Mandat non accepté : le contrat en vigueur ne prévoit pas encore cette prime. Elle se valide dès que l'avenant qui la prévoit est accepté et enregistré.";

const CONTRATS_ILLISIBLES =
  "Les avenants n'ont pas pu être lus. Rechargez la page dans un instant.";

const MESSAGES_ERREUR: Readonly<Record<string, string>> = {
  accord_recu: "L'accord n'a pas pu être enregistré. Rechargez la page et réessayez.",
  accord_facture: "L'accord n'a pas pu être enregistré. Rechargez la page et réessayez.",
  accord_facture_retrait: "L'accord n'a pas pu être retiré. Choisissez un motif et réessayez.",
  accord_recu_case: "Cochez « J'ai son e-mail d'accord » avant d'enregistrer.",
  eteint: "La validation des primes est éteinte.",
  session: "Session expirée : reconnectez-vous.",
  role: "Seul un super administrateur peut valider ou refuser une prime.",
  inconnu: "Prime introuvable.",
  deja_decidee: "Cette prime a déjà été décidée.",
  commission_non_gardable:
    "La commission de cette prime n'est plus gardable (annulée, retenue ou déjà reprise) : confirmez la reprise pour terminer la prime.",
  contrat:
    "Pas assez de Journées pendant le contrat (jour de la commande ou du seuil, selon le règlement).",
  contrat_primes: CONTRAT_SANS_PRIMES,
  contrat_illisible: MESSAGE_CONTRAT_ILLISIBLE,
  avenant_refuse: MESSAGE_CHALLENGE_FERME,
  registre: MESSAGE_REGISTRE_PRIME,
  sous_seuil: "Le recompte est repassé sous le seuil : la prime n'est plus due.",
  compte_baisse:
    "Le compte a baissé pendant la validation (encaissement rejeté) : rien n'a été versé. Relancez le constat, puis validez de nouveau si la prime reste due.",
  litige: "Une commission retenue est en litige.",
  challenge_annule: "Ce challenge a été archivé avant de commencer : aucune prime n'est due.",
  source: "Le recompte est indisponible.",
  constat_source:
    "Le constat n'a pas pu être relancé : une source de données est indisponible. Aucune prime n'a été modifiée. Réessayez plus tard.",
  constat_technique: "Le constat n'a pas pu être relancé. Réessayez plus tard.",
  constat_prix_minimum:
    "Le prix minimum demandé par le règlement n'est pas réglé sur le serveur, ou diffère du montant écrit. Aucune prime n'a été créée ni recalculée. Une prime dont les commandes ont été remboursées peut être passée à reprendre.",
  constat_paliers:
    "Les niveaux de ce challenge ne se lisent pas. Aucune prime n'a été créée ni recalculée. Une prime dont les commandes ont été remboursées peut être passée à reprendre.",
  prix_minimum:
    "Le prix minimum demandé par le règlement n'est pas réglé sur le serveur, ou diffère du montant écrit. Rien n'a été modifié.",
  motif: "Indiquez un motif de 3 à 300 caractères.",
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
  compte_remonte: "Le compte a remonté : la prime est de nouveau due.",
  reprise_periode_ouverte:
    "La période de cette prime court encore : le compte peut remonter. La somme reste suspendue ; confirmez la reprise une fois la période et ses paiements terminés.",
  reprise_impossible: "La reprise n'a pas pu être enregistrée.",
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
  reglement_non_accepte:
    "Le règlement demande un accord avant le versement, et cette personne ne l'a pas encore donné. La prime reste « à valider » : rien n'est perdu.",
  prime_acquise:
    "Le virement de cette prime est fait : elle est acquise. Dans l'outil, seule une fraude la fait reprendre. Erreur de calcul ou double versement : à traiter avec la direction.",
  pas_versee: "La reprise pour fraude ne concerne qu'une prime dont le virement est fait.",
  lot_commande: "Un lot est commandé : annulez d'abord la commande.",
  pieces:
    "Chaque numéro de facture doit être celui d'une vente de cette personne, payée en entier, qui compte et qu'aucune autre prime du même niveau ne tient.",
  pieces_manquantes:
    "Avec ses autres ventes de la période, cette personne atteint un niveau plus haut : ajoutez les factures manquantes, ou laissez le constat créer la prime.",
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
  niveaux_modifies:
    "Les niveaux ou le règlement de ce challenge ne sont plus ceux de la publication : validation impossible. Rien n'a été modifié.",
  rien_a_ramener: "Aucune ligne de cette prime n'attend d'être ramenée au niveau atteint.",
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
  compte_change:
    "Le nombre de Journées a changé depuis l'affichage. Contrôlez l'origine des Journées, puis validez de nouveau.",
  lot_vide: "Cochez au moins une prime.",
  lot_trop_grand: "Trop de primes cochées : 30 au plus en une fois.",
};

const centimes = (v: string | undefined): number | null =>
  v && /^\d{1,10}$/.test(v) ? Number(v) : null;

const texte = (code: string | undefined, table: Readonly<Record<string, string>>): string | null =>
  code !== undefined && Object.hasOwn(table, code) ? (table[code] ?? null) : null;

interface LignePrime {
  id: string;
  nom: string;
  /** Prime de présentation : qui a été présenté, ou que la personne l'a été. */
  precision: string | null;
  nbJournees: number;
  atteintLe: string;
  statut: string;
  /** La version en vigueur ne prévoit pas les primes : la validation serait refusée. */
  contratSansPrimes: boolean;
  /** Aucune version de contrat enregistrée : un avenant ne peut pas être proposé. */
  contratIllisible: boolean;
  /** Avenant refusé avant la publication, pas accepté à temps : la validation serait refusée. */
  ferme: boolean;
  /** Due sans avenant : la personne établira sa facture, aucune autofacture. */
  surFacture: boolean;
  /** Le virement est fait : la prime est acquise (fraude exceptée). */
  versee: boolean;
  /** À reprendre, et une de ses commissions n'est pas encore virée. */
  resteAReprendre: boolean;
  /** Le dernier essai a buté sur une adresse ou un domaine d'e-mail en commun avec un client. */
  lienAVerifier: boolean;
  /** Validée alors que le jalon des présentations n'était pas au vert : le motif. */
  alerteJalon: string | null;
  /** Le règlement demande un accord, et cette personne ne l'a pas encore donné. */
  sansAccord: boolean;
  apporteurId: string;
  /** Lues seulement avec les paliers. */
  niveau: number | null;
  montantCents: number | null;
  corrige: boolean;
  journeesComptees: Array<{ numero: string; journees: number; forcee: boolean }>;
  complement: { id: string; montantCents: number } | null;
  aRamener: boolean;
  /** Complément refusé par une personne : il peut être rétabli. */
  complementRefuse: string | null;
  /** Niveau visé par la prime du mois, et une vente de ce mois attend : il ne se valide pas encore. */
  enAttenteDuMois: boolean;
}

const colonnes: ReadonlyArray<AdminTableColumn<LignePrime>> = [
  {
    key: "apporteur",
    header: "Apporteur",
    cell: (l) => (
      <>
        {l.nom || "Apporteur"}
        {l.precision ? <p className="text-[length:var(--text-admin-sm)]">{l.precision}</p> : null}
      </>
    ),
  },
  { key: "journees", header: "Journées retenues", cell: (l) => l.nbJournees, align: "right" },
  { key: "atteintLe", header: "Jour d'atteinte", cell: (l) => l.atteintLe },
  {
    key: "statut",
    header: "Statut",
    cell: (l) => (
      <>
        <span className="inline-flex flex-wrap items-center gap-[var(--space-admin-2)]">
          <AdminBadge tone={TON_STATUT[l.statut] ?? "neutral"}>
            {LIBELLE_STATUT[l.statut] ?? l.statut}
          </AdminBadge>
          {l.sansAccord ? <AdminBadge tone="warning">Accord pas encore donné</AdminBadge> : null}
        </span>
        {l.alerteJalon ? (
          <p className="text-[length:var(--text-admin-sm)]">Alerte jalon, {l.alerteJalon}</p>
        ) : null}
      </>
    ),
  },
];

const colonnesDesPaliers: ReadonlyArray<AdminTableColumn<LignePrime>> = [
  { key: "niveau", header: "Niveau", cell: (l) => l.niveau ?? "", align: "right" },
  {
    key: "montant",
    header: "Montant HT",
    cell: (l) =>
      l.montantCents === null
        ? ""
        : `${montantEnLettres(l.montantCents)}${l.corrige ? " (corrigé à la main)" : ""}`,
    align: "right",
  },
];

function FormulaireFraude({ id, challengeId }: { id: string; challengeId: string }) {
  return (
    <form
      action={reprendrePrimePourFraudeAction}
      className="relative flex flex-wrap items-center justify-end gap-[var(--space-admin-2)]"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="challengeId" value={challengeId} />
      <label className="sr-only" htmlFor={`fraude-${id}`}>
        Motif de la fraude
      </label>
      <input
        id={`fraude-${id}`}
        type="text"
        name="motif"
        required
        minLength={3}
        maxLength={300}
        placeholder="Motif de la fraude"
        className="admin-input"
      />
      <BoutonEnvoi className="admin-button-danger">Reprendre pour fraude</BoutonEnvoi>
    </form>
  );
}

const champ = "flex flex-col gap-1 text-left text-[length:var(--text-admin-sm)]";
const formulaire = "relative flex flex-col items-stretch gap-[var(--space-admin-2)]";

function Caches({ l, challengeId }: { l: LignePrime; challengeId: string }) {
  return (
    <>
      <input type="hidden" name="id" value={l.id} />
      <input type="hidden" name="challengeId" value={challengeId} />
    </>
  );
}

function ChampMotif() {
  return (
    <label className={champ}>
      Motif (obligatoire). N&apos;écrivez aucun nom.
      <input
        type="text"
        name="motif"
        required
        minLength={3}
        maxLength={300}
        className="admin-input"
      />
    </label>
  );
}

/** Lot 5-D12 : complément à décider, ligne à ramener, correction avant versement, rétablissement. */
function GestesAvantVersement({ l, challengeId }: { l: LignePrime; challengeId: string }) {
  // Le montant se corrige avant décision ou après validation ; une Journée aussi quand la prime est
  // « à reprendre » ou refusée, sinon une décision prise par erreur ne se retirerait pas.
  const montantCorrigeable = !l.versee && (l.statut === "a_valider" || l.statut === "validee");
  const journeeDecidable = !l.versee && l.statut !== "reprise";
  return (
    <div className="flex flex-col items-stretch gap-[var(--space-admin-3)] text-left">
      {l.complement ? (
        <>
          <p className="text-[length:var(--text-admin-sm)]">
            Complément à valider : {montantEnLettres(l.complement.montantCents)} HT
          </p>
          {l.enAttenteDuMois ? null : (
            <form action={validerPrimeAction} className={formulaire}>
              <Caches l={l} challengeId={challengeId} />
              <input type="hidden" name="versement" value={l.complement.id} />
              <input type="hidden" name="montant" value={l.complement.montantCents} />
              <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
                <input type="checkbox" name="origine" required />
                Origine de chaque Journée contrôlée à la main
              </label>
              {l.lienAVerifier ? (
                <label className={champ}>
                  Adresse ou domaine d&apos;e-mail en commun avec un client : ce que vous avez
                  vérifié
                  <input type="text" name="lien" required maxLength={300} className="admin-input" />
                </label>
              ) : null}
              <BoutonEnvoi className="admin-button">Valider le complément</BoutonEnvoi>
            </form>
          )}
          <form action={refuserPrimeAction} className={formulaire}>
            <Caches l={l} challengeId={challengeId} />
            <input type="hidden" name="versement" value={l.complement.id} />
            <ChampMotif />
            <BoutonEnvoi className="admin-button-danger">Refuser le complément</BoutonEnvoi>
          </form>
        </>
      ) : null}
      {l.aRamener ? (
        <form action={ramenerAuNiveauAction} className={formulaire}>
          <Caches l={l} challengeId={challengeId} />
          <p className="text-[length:var(--text-admin-sm)]">
            Le niveau atteint a baissé : une ligne déjà sur autofacture est suspendue.
          </p>
          <ChampMotif />
          <BoutonEnvoi className="admin-button">Ramener au niveau atteint</BoutonEnvoi>
        </form>
      ) : null}
      {l.statut === "refusee" ? (
        <form action={retablirPrimeAction} className={formulaire}>
          <Caches l={l} challengeId={challengeId} />
          <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            <input type="checkbox" name="avoir" />
            J&apos;ai lu l&apos;avoir : il ne porte pas sur les Journées (seulement si un avoir a
            causé le refus)
          </label>
          <ChampMotif />
          <BoutonEnvoi className="admin-button">Rétablir</BoutonEnvoi>
        </form>
      ) : null}
      {/* Corrigée à la main : la validation refuserait, et le constat retirerait le complément. */}
      {l.complementRefuse && !l.corrige ? (
        <form action={retablirPrimeAction} className={formulaire}>
          <Caches l={l} challengeId={challengeId} />
          <input type="hidden" name="versement" value={l.complementRefuse} />
          <ChampMotif />
          <BoutonEnvoi className="admin-button">Rétablir le complément refusé</BoutonEnvoi>
        </form>
      ) : null}
      {journeeDecidable ? (
        <details>
          <summary className="cursor-pointer text-[length:var(--text-admin-sm)] underline">
            Corriger avant versement
          </summary>
          <div className="mt-[var(--space-admin-3)] flex flex-col gap-[var(--space-admin-4)]">
            {montantCorrigeable ? (
              <form action={corrigerMontantPrimeAction} className={formulaire}>
                <Caches l={l} challengeId={challengeId} />
                <label className={champ}>
                  Nouveau montant total HT, en euros
                  <input
                    type="text"
                    name="montant"
                    inputMode="decimal"
                    required
                    className="admin-input"
                  />
                </label>
                <label className={champ}>
                  Nature de la correction
                  <select name="code" required className="admin-input">
                    <option value="erreur_calcul">Erreur de calcul</option>
                    <option value="journee_mal_comptee">Journée mal comptée</option>
                    <option value="reglage_errone">Réglage erroné</option>
                    <option value="autre">Autre</option>
                  </select>
                </label>
                <ChampMotif />
                <BoutonEnvoi className="admin-button">Corriger le montant</BoutonEnvoi>
              </form>
            ) : null}
            {montantCorrigeable && l.corrige ? (
              <form action={retirerCorrectionAction} className={formulaire}>
                <Caches l={l} challengeId={challengeId} />
                <ChampMotif />
                <BoutonEnvoi className="admin-button">Retirer la correction</BoutonEnvoi>
              </form>
            ) : null}
            <form action={deciderJourneeAction} className={formulaire}>
              <Caches l={l} challengeId={challengeId} />
              <input type="hidden" name="apporteurId" value={l.apporteurId} />
              <p className="text-[length:var(--text-admin-sm)]">
                Journées comptées :{" "}
                {l.journeesComptees.length === 0
                  ? "aucune"
                  : l.journeesComptees
                      .map((j) => `${j.numero} (${j.journees}${j.forcee ? ", à la main" : ""})`)
                      .join(", ")}
              </p>
              <label className={champ}>
                Numéro de la facture
                <input type="text" name="facture" required maxLength={80} className="admin-input" />
              </label>
              <label className={champ}>
                Décision
                <select name="geste" required className="admin-input">
                  <option value="ecarter">Écarter</option>
                  <option value="compter">Compter à la main</option>
                  <option value="retirer">Retirer la décision à la main</option>
                </select>
              </label>
              <label className={champ}>
                Nombre de Journées à écarter (vide : toutes)
                <input type="number" name="journees" min={1} max={1000} className="admin-input" />
              </label>
              <ChampMotif />
              <BoutonEnvoi className="admin-button">Enregistrer la décision</BoutonEnvoi>
            </form>
          </div>
        </details>
      ) : null}
    </div>
  );
}

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function PrimesChallengePage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const acces = await gardeLectureEchanges(
    `/fr/${adminPrefix}/login`,
    () =>
      "Les primes d'un challenge montrent le nom des apporteurs : elles sont réservées à Williams et aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesConsoleActifs() || !challengesPrimesActifs()) return <ChallengesEteints />;
  if (!UUID.test(id)) notFound();
  const challenge = await lireChallenge(id);
  if (!challenge) notFound();

  const peutDecider = peutEngager(acces.role, "valider_prime");
  const sp = await searchParams;
  const finPassee = new Date().toISOString().slice(0, 10) > challenge.finLe;
  // Carte de l'année et Premiers pas créent des primes pendant la période : le bouton y est utile.
  let primesEnCoursDePeriode = false;
  // Un challenge à niveaux : lui seul montre « Prime enregistrée » avant la validation.
  let aDesNiveaux = false;
  if (challengesPaliersActifs()) {
    try {
      const n = await prisma.challengeApporteur.findUnique({
        where: { id },
        select: { niveau: true },
      });
      aDesNiveaux = !!n?.niveau;
      primesEnCoursDePeriode =
        peutDecider && !finPassee && !!n && (estCarteDeLAnnee(n) || niveauDe(n) === "demarrage");
    } catch {
      // Illisible : le bouton reste celui d'avant.
    }
  }
  const retour = `/fr/${adminPrefix}/apporteurs/challenges`;

  const primes = await prisma.challengePrime.findMany({ where: { challengeId: id } });
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...new Set(primes.map((p) => p.apporteurId))] } },
    select: { id: true, prenom: true, nom: true, signatureApporteur: true, resilieAt: true },
  });
  const nomComplet = (a: { prenom: string | null; nom: string | null }) =>
    [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ").trim();
  const nomDe = new Map(apporteurs.map((a) => [a.id, nomComplet(a)]));
  // Les personnes présentées : lecture à part, pour ne toucher ni aux voies ni aux contrats ci-dessous.
  const presentes = [...new Set(primes.flatMap((p) => (p.presenteId ? [p.presenteId] : [])))];
  const nomsPresentes = new Map(
    presentes.length === 0
      ? []
      : (
          await prisma.apporteurReseau.findMany({
            where: { id: { in: presentes } },
            select: { id: true, prenom: true, nom: true },
          })
        ).map((a) => [a.id, nomComplet(a)]),
  );
  // `null` : avenants illisibles, la validation est bloquée pour toutes les lignes.
  const voies = await voiesDesPrimes(apporteurs, challenge, new Date());
  const sansVersion = new Set(
    apporteurs.filter((a) => versionContratSignee(a.signatureApporteur) === null).map((a) => a.id),
  );
  // L'équipe l'apprend ici, sans avoir à cliquer sur « Valider ».
  const sansAccord = await accordsManquants(
    id,
    primes.filter((p) => p.statut === "a_valider").map((p) => p.apporteurId),
  );
  const commissionIds = primes.map((p) => p.commissionId).filter((c): c is string => !!c);
  const versees = new Set(
    commissionIds.length === 0
      ? []
      : (
          await prisma.commissionApporteur.findMany({
            where: { id: { in: commissionIds }, statut: "versee" },
            select: { id: true },
          })
        ).map((c) => c.id),
  );
  // Une prime versée en plusieurs fois : sa première somme peut être virée, et une autre rester à reprendre.
  const resteAReprendre = new Set<string>();
  for (const p of primes) {
    if (p.statut !== "a_reprendre" || p.palierRang == null) continue;
    if (!p.commissionId || !versees.has(p.commissionId)) continue;
    const sommes = await commissionsDeLaPrime(prisma, p);
    if (
      sommes.some(
        ({ commission: c }) =>
          c.statut !== "versee" && !STATUTS_COMMISSION_ETEINTE.includes(c.statut),
      )
    )
      resteAReprendre.add(p.id);
  }
  // Lot 5-D12 : éteint, rien de plus n'est lu ni affiché.
  const paliers = challengesPaliersActifs();
  const complements = new Map<string, { id: string; montantCents: number; rang: number }>();
  const aRamener = new Set<string>();
  const refuses = new Map<string, string>();
  if (paliers) {
    const attente = await prisma.challengePrimeVersement.findMany({
      where: { primeId: { in: primes.map((p) => p.id) }, statut: "a_valider" },
      orderBy: { palierRang: "asc" },
      select: { id: true, primeId: true, montantHtCents: true, palierRang: true },
    });
    // Le plus haut l'emporte : c'est lui que la validation prend.
    for (const v of attente)
      complements.set(v.primeId, {
        id: v.id,
        montantCents: v.montantHtCents,
        rang: v.palierRang,
      });
    const ecartes = await prisma.challengePrimeVersement.findMany({
      where: {
        primeId: { in: primes.map((p) => p.id) },
        statut: "refusee",
        decideePar: { not: null },
      },
      orderBy: { palierRang: "asc" },
      select: { id: true, primeId: true },
    });
    for (const v of ecartes) refuses.set(v.primeId, v.id);
    for (const p of primes) {
      if (p.statut !== "validee") continue;
      const sommes = await commissionsDeLaPrime(prisma, p);
      if (
        sommes.some(
          ({ commission: c }) =>
            c.statut !== "versee" &&
            !!c.litigeDepuis &&
            (c.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_NIVEAU_A_VERIFIER),
        )
      )
        aRamener.add(p.id);
    }
  }
  const lignes: LignePrime[] = primes
    .map((p) => ({
      id: p.id,
      nom: nomDe.get(p.apporteurId) ?? "",
      precision: precisionDeCooptation(p, nomsPresentes),
      nbJournees: p.nbJournees,
      atteintLe: dateFr(p.atteintLe.toISOString().slice(0, 10)),
      statut: p.statut,
      contratSansPrimes: !voies?.has(p.apporteurId),
      contratIllisible:
        voies !== null && !voies.has(p.apporteurId) && sansVersion.has(p.apporteurId),
      ferme: voies?.get(p.apporteurId) === "ferme",
      surFacture: voies?.get(p.apporteurId) === "facture_apporteur",
      versee: !!p.commissionId && versees.has(p.commissionId),
      resteAReprendre: resteAReprendre.has(p.id),
      lienAVerifier: (p.motif ?? "").startsWith("[contrôle] lien_client"),
      alerteJalon: (p.motif ?? "").startsWith("[jalon] ")
        ? (p.motif ?? "").slice("[jalon] ".length)
        : null,
      sansAccord: p.statut === "a_valider" && sansAccord.has(p.apporteurId),
      apporteurId: p.apporteurId,
      niveau: p.palierRang ?? null,
      montantCents: p.montantCorrigeHtCents ?? p.montantHtCents ?? challenge.primeHtCents ?? null,
      corrige: p.montantCorrigeHtCents != null,
      journeesComptees: (paliers && Array.isArray(p.preuves)
        ? (p.preuves as unknown as Array<{ numero: string; journees: number; forcee?: boolean }>)
        : []
      ).map((j) => ({ numero: j.numero, journees: j.journees, forcee: !!j.forcee })),
      complement: (p.statut === "validee" ? complements.get(p.id) : null) ?? null,
      aRamener: aRamener.has(p.id),
      complementRefuse: (p.statut === "validee" ? refuses.get(p.id) : null) ?? null,
      enAttenteDuMois: false,
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.id.localeCompare(b.id));

  // Prime d'un challenge du mois comprise dans les niveaux visés : dite sur la ligne, attente comprise.
  const lue = lirePrimeComprise(challenge.reglement ?? "");
  const publie =
    paliers && estPrimeCompriseLue(lue)
      ? await prisma.challengeApporteur.findUnique({
          where: { id },
          select: {
            id: true,
            version: true,
            niveau: true,
            seuil: true,
            primeHtCents: true,
            reglement: true,
          },
        })
      : null;
  if (publie && niveauDe(publie) === "demarrage" && estPrimeCompriseLue(lue)) {
    const niveauxPublies = (await lirePaliers([publie])).get(publie.id) ?? null;
    const vises = niveauxPublies ? (rangsVisesPar(lue.seuilsVises, niveauxPublies) ?? []) : [];
    const maintenant = new Date();
    const nomDuMois = (mois: string) => mois.split(" ")[0] ?? mois;
    let lues: ReturnType<typeof lireVentes> | null = null;
    const ventes = () => (lues ??= lireVentes(true, true, true));
    for (const l of lignes) {
      const p = primes.find((x) => x.id === l.id)!;
      const rang = complements.has(p.id) && l.complement ? complements.get(p.id)!.rang : l.niveau;
      if (rang === null || !vises.includes(rang)) continue;
      if (p.statut === "refusee" || p.statut === "reprise") continue;
      const dit: string[] = [];
      let j = 0;
      if (p.statut === "a_valider" || l.complement) {
        const c = await lirePrimeCompriseDe({
          challenge: publie,
          apporteurId: p.apporteurId,
          aujourdhui: jourParisDe(maintenant),
          recompter: recompterPrime,
          ventes,
        });
        if (c.etat !== "lue") continue;
        j = c.primeHtCents;
        l.enAttenteDuMois = c.attente;
        if (c.attente)
          dit.push(
            `En attente : une vente ${deMois(nomDuMois(c.mois))} attend son paiement, ce niveau se valide plus tard.`,
          );
        if (jourParisDe(maintenant) > c.jusquAu && c.ventesEnAttente > 0)
          dit.push(
            `${c.ventesEnAttente} facture(s) ${deMois(nomDuMois(c.mois))} sans paiement enregistré : vérifiez la banque avant de valider.`,
          );
      } else if (!l.corrige) {
        const e = await primeCompriseEnregistree(
          publie.reglement,
          niveauxPublies,
          p.palierRang,
          p.montantHtCents ?? 0,
        );
        if (e.etat === "lue") j = e.primeHtCents;
      }
      if (j > 0)
        dit.unshift(`Prime ${deMois(nomDuMois(lue.mois))} comprise : ${montantEnLettres(j)}.`);
      if (dit.length > 0) l.precision = [l.precision, ...dit].filter(Boolean).join(" ");
    }
  }

  // Accord « faites la facture » : réglage éteint et aucun accord, rien ne s'affiche.
  const saisieAccord = accordFacturePrimeActif();
  const accordsFacture = await accordsDuChallenge(id);
  const jourAccord = (d: Date) =>
    d.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Paris",
    });
  const lignesAccord: LigneAccordFacture[] = lignes
    .filter(
      (l) =>
        (l.statut === "a_valider" || l.statut === "validee") &&
        (accordsFacture.has(l.apporteurId) || (saisieAccord && l.surFacture)),
    )
    .filter((l, i, tout) => tout.findIndex((x) => x.apporteurId === l.apporteurId) === i)
    .map((l) => {
      const a = apporteurs.find((x) => x.id === l.apporteurId);
      const accord = accordsFacture.get(l.apporteurId);
      return {
        apporteurId: l.apporteurId,
        nom: l.nom,
        donneLe: accord ? jourAccord(accord) : null,
        contratFini: !!a?.resilieAt,
        prenom: decryptPii(a?.prenom ?? null) ?? "",
        montant: euros(l.montantCents ?? 0),
      };
    });

  // « Pourquoi ce montant ? » : une prime à la fois, à la demande (la lecture porte sur tout le réseau).
  const demandee = lignes.find((l) => l.id === sp.pourquoi) ?? null;
  const explication = demandee && paliers ? await expliquerPrime(demandee.id) : null;
  const simulation = sp.simulation === "1" && paliers ? await simulerChallenge(id) : null;
  const nomsSimules = new Map<string, string>(nomDe);
  if (simulation?.ok) {
    const autres = await prisma.apporteurReseau.findMany({
      where: { id: { in: simulation.lignes.map((l) => l.apporteurId) } },
      select: { id: true, prenom: true, nom: true },
    });
    for (const a of autres) nomsSimules.set(a.id, nomComplet(a));
  }
  // Personnes proposées pour une prime à la main : sans prime sur ce challenge, hors dossiers d'essai.
  let candidats: { id: string; nom: string }[] = [];
  let candidatsLisibles = true;
  if (peutDecider && paliers && challenge.statut !== "brouillon") {
    try {
      const tous = await prisma.apporteurReseau.findMany({
        where: { statut: { in: ["signe", "resilie"] } },
        select: { id: true, prenom: true, nom: true },
      });
      const essais = await idsDossiersEssai(tous.map((a) => a.id));
      candidats = tous
        .filter((a) => !nomDe.has(a.id) && !essais.has(a.id))
        .map((a) => ({ id: a.id, nom: nomComplet(a) || "Apporteur" }))
        .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    } catch {
      candidatsLisibles = false;
    }
  }

  // En lot : jamais un bouton bloqué, ni un lien avec un client (à écrire prime par prime).
  const enLot =
    peutDecider && challengesPaliersActifs()
      ? new Set(
          lignes
            .filter(
              (l) =>
                l.statut === "a_valider" &&
                !l.contratSansPrimes &&
                !l.ferme &&
                !l.lienAVerifier &&
                !l.enAttenteDuMois,
            )
            .map((l) => l.id),
        )
      : new Set<string>();

  // Ce qu'un clic verserait aujourd'hui, lu par la validation elle-même, sans rien écrire.
  const verifiables = new Map<string, number>();
  if (peutDecider && paliers) {
    for (const l of lignes) {
      if (l.statut !== "a_valider" || l.niveau === null || l.montantCents === null) continue;
      // Une lecture en échec ne dit rien : la page et ses boutons restent, le clic revérifie tout.
      try {
        const r = await validerPrime(l.id, true, "", undefined, undefined, true);
        if (r.ok && r.verifiableHtCents !== undefined && r.verifiableHtCents < l.montantCents)
          verifiables.set(l.id, r.verifiableHtCents);
      } catch {
        // Rien à afficher pour cette ligne.
      }
    }
  }
  const phraseVerifiable = (id: string): string | null => {
    const v = verifiables.get(id);
    if (v === undefined) return null;
    return v === 0
      ? "Rien n'est vérifiable aujourd'hui (rapport, délai ou contrôle en attente)."
      : `${montantEnLettres(v)} HT vérifiables aujourd'hui : un clic ne verse que cette somme.`;
  };

  // Les gestes d'une prime : les mêmes formulaires dans les deux dessins.
  const gestesDe = (l: LignePrime) => {
    const decisions =
      l.statut === "a_valider" ? (
        <div className="flex flex-wrap items-center justify-end gap-[var(--space-admin-3)]">
          {l.enAttenteDuMois ? null : (
            <form action={validerPrimeAction}>
              <input type="hidden" name="id" value={l.id} />
              <input type="hidden" name="challengeId" value={id} />
              <input type="hidden" name="montant" value={l.montantCents ?? ""} />
              <label className="mr-[var(--space-admin-2)] inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
                <input type="checkbox" name="origine" required />
                Origine de chaque Journée contrôlée à la main, selon le règlement de ce challenge
              </label>
              {l.lienAVerifier ? (
                <label className="flex flex-col gap-1 text-left text-[length:var(--text-admin-sm)]">
                  Adresse ou domaine d&apos;e-mail en commun avec un client : ce que vous avez
                  vérifié
                  <input
                    type="text"
                    name="lien"
                    required
                    minLength={3}
                    maxLength={300}
                    className="admin-input"
                  />
                </label>
              ) : null}
              {l.surFacture && accordsFacture.has(l.apporteurId) ? (
                <p className="text-left text-[length:var(--text-admin-sm)]">
                  {phraseAccordConsole(jourAccord(accordsFacture.get(l.apporteurId)!))}
                </p>
              ) : l.surFacture ? (
                <p className="text-left text-[length:var(--text-admin-sm)]">
                  Due sans avenant : aucune autofacture ne partira. La personne vous envoie sa
                  facture.
                  {saisieAccord ? ` ${phraseAccordConsole(null)}` : ""}
                </p>
              ) : null}
              {l.ferme || l.contratIllisible ? (
                <p id={`ferme-${l.id}`} className="text-left text-[length:var(--text-admin-sm)]">
                  {l.ferme ? MESSAGE_CHALLENGE_FERME : MESSAGE_CONTRAT_ILLISIBLE}
                </p>
              ) : null}
              {!consoleDessinActif() && phraseVerifiable(l.id) ? (
                <p className="text-left text-[length:var(--text-admin-sm)] font-semibold">
                  {phraseVerifiable(l.id)}
                </p>
              ) : null}
              <BoutonEnvoi
                className="admin-button"
                disabled={l.contratSansPrimes || l.ferme}
                aria-describedby={
                  l.ferme || l.contratIllisible
                    ? `ferme-${l.id}`
                    : l.contratSansPrimes
                      ? "blocage-contrat"
                      : undefined
                }
              >
                Valider
              </BoutonEnvoi>
            </form>
          )}
          <form
            action={refuserPrimeAction}
            className="relative flex flex-wrap items-center gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="id" value={l.id} />
            <input type="hidden" name="challengeId" value={id} />
            <label className="sr-only" htmlFor={`motif-${l.id}`}>
              Motif du refus
            </label>
            <input
              id={`motif-${l.id}`}
              type="text"
              name="motif"
              required
              minLength={3}
              maxLength={300}
              placeholder="Motif du refus"
              className="admin-input"
            />
            <BoutonEnvoi className="admin-button-danger">Refuser</BoutonEnvoi>
          </form>
        </div>
      ) : l.statut === "a_reprendre" ? (
        <div className="flex flex-wrap items-start justify-end gap-[var(--space-admin-3)]">
          {[
            {
              action: confirmerReprisePrimeAction,
              bouton: "Confirmer la reprise",
              classe: "admin-button-danger",
              // Tout est déjà viré : elle est acquise, le serveur refuserait.
              cache: l.versee && !l.resteAReprendre,
            },
            {
              action: garderPrimeAction,
              bouton: "Garder la prime",
              classe: "admin-button",
              cache: false,
            },
          ]
            .filter((f) => !f.cache)
            .map((f) => (
              <form
                key={f.bouton}
                action={f.action}
                className="relative flex flex-wrap items-center gap-[var(--space-admin-2)]"
              >
                <input type="hidden" name="id" value={l.id} />
                <input type="hidden" name="challengeId" value={id} />
                <label className="sr-only" htmlFor={`motif-${f.bouton}-${l.id}`}>
                  Motif : {f.bouton}
                </label>
                <input
                  id={`motif-${f.bouton}-${l.id}`}
                  type="text"
                  name="motif"
                  required
                  minLength={3}
                  maxLength={300}
                  placeholder="Motif"
                  className="admin-input"
                />
                <BoutonEnvoi className={f.classe}>{f.bouton}</BoutonEnvoi>
              </form>
            ))}
          {l.versee ? <FormulaireFraude id={l.id} challengeId={id} /> : null}
        </div>
      ) : l.statut === "validee" && l.versee ? (
        <FormulaireFraude id={l.id} challengeId={id} />
      ) : null;
    return paliers ? (
      <div className="flex flex-col items-stretch gap-[var(--space-admin-3)]">
        <Link
          href={`${retour}/${id}/primes?pourquoi=${l.id}#pourquoi`}
          className="min-h-[44px] content-center text-[length:var(--text-admin-sm)] underline"
        >
          Pourquoi ce montant ?
        </Link>
        {decisions}
        <GestesAvantVersement l={l} challengeId={id} />
      </div>
    ) : (
      decisions
    );
  };

  const enTete = (
    <>
      <Link href={`${retour}/${id}`} className="text-[length:var(--text-admin-sm)] underline">
        ← Challenge
      </Link>
      <AdminPageHeader
        title={`Primes — ${challenge.titre}`}
        description={`${
          paliers
            ? "Chaque apporteur gagne la prime du niveau qu'il atteint."
            : "Chaque apporteur au seuil gagne la même prime."
        } Liste triée par nom, jamais par nombre.`}
      />
      {challenge.suspendu ? (
        <p className="admin-alert">
          Challenge suspendu : le constat ne compte que ce qui a été facturé et payé avant la
          suspension.
        </p>
      ) : null}
      {texte(sp.retour, MESSAGES_RETOUR) ? (
        <p role="status" className="admin-alert admin-alert-success">
          {sp.retour === "constat" && /^\d{1,4}$/.test(sp.n ?? "")
            ? `Constat relancé : ${sp.n} prime(s) créée(s).`
            : texte(sp.retour, MESSAGES_RETOUR)}
          {sp.retour === "validee" && centimes(sp.verse) !== null && centimes(sp.attend) !== null
            ? ` Attention : ${montantEnLettres(centimes(sp.verse)!)} HT validés seulement, ${montantEnLettres(centimes(sp.attend)!)} HT de moins que la somme affichée. Si ce niveau est ensuite vérifié (rapport, délai), un complément vous sera proposé.`
            : ""}
          {sp.retour === "validee" && sp.plafond === "1"
            ? " Le plafond annuel de cette personne est dépassé (voir les alertes). La prime n'est pas réduite."
            : ""}
        </p>
      ) : null}
      {peutDecider && (finPassee || primesEnCoursDePeriode) ? (
        <form action={relancerConstatAction}>
          <input type="hidden" name="challengeId" value={id} />
          <BoutonEnvoi className="admin-button">Relancer le constat</BoutonEnvoi>
        </form>
      ) : null}
      {texte(sp.erreur, MESSAGES_ERREUR) ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {texte(sp.erreur, MESSAGES_ERREUR)}
        </p>
      ) : null}
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Une prime « à reprendre » a sa commission gelée. Confirmer la reprise l&apos;annule, ou la
        retient si elle est déjà facturée. Une somme déjà virée est acquise.
      </p>
      {lignes.some(
        (l) => l.statut === "a_valider" && l.contratSansPrimes && !l.contratIllisible,
      ) ? (
        <p id="blocage-contrat" className="admin-alert admin-alert-error">
          Bouton « Valider » bloqué pour une ou plusieurs primes.{" "}
          {voies === null ? CONTRATS_ILLISIBLES : CONTRAT_SANS_PRIMES} La prime reste « à valider »
          : rien n&apos;est perdu.
        </p>
      ) : null}
      <RapportDuLot
        validees={sp.lot}
        refus={sp.refus}
        partiel={sp.partiel}
        noms={new Map(lignes.map((l) => [l.id, l.nom || "Apporteur"]))}
        messages={MESSAGES_ERREUR}
      />
      {peutDecider && lignes.some((l) => l.sansAccord) ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-2)] font-semibold">Accords pas encore donnés</h2>
          <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            À saisir seulement si la personne vous a écrit son accord : gardez son e-mail.
          </p>
          {lignes
            .filter((l) => l.sansAccord)
            .map((l) => (
              <form
                key={l.id}
                action={accordRecuAction}
                className="flex flex-wrap items-center gap-[var(--space-admin-2)]"
              >
                <input type="hidden" name="challengeId" value={id} />
                <input type="hidden" name="apporteurId" value={l.apporteurId} />
                <span>{l.nom || "Apporteur"}</span>
                <label className="flex min-h-12 items-center gap-[var(--space-admin-2)]">
                  <input type="checkbox" name="confirme" value="oui" required />
                  J&apos;ai son e-mail d&apos;accord
                </label>
                <BoutonEnvoi className="admin-button-secondary">Accord reçu par e-mail</BoutonEnvoi>
              </form>
            ))}
        </AdminCard>
      ) : null}
      {peutDecider ? (
        <AccordsFacture
          challengeId={id}
          titre={challenge.titre}
          lignes={lignesAccord}
          saisieOuverte={saisieAccord}
        />
      ) : null}
      {enLot.size > 0 ? <FormulaireDuLot challengeId={id} /> : null}
      {explication ? (
        explication.ok ? (
          <>
            <PourquoiCeMontant nom={demandee!.nom || "Apporteur"} x={explication.explication} />
            {explication.explication.primeComprise ? (
              <p className="text-[length:var(--text-admin-sm)]">
                Prime {deMois(explication.explication.primeComprise.mois.split(" ")[0] ?? "")}{" "}
                comprise : {montantEnLettres(explication.explication.primeComprise.primeHtCents)}{" "}
                hors taxes.
              </p>
            ) : null}
          </>
        ) : (
          <p role="alert" className="admin-alert admin-alert-error">
            Le détail de cette prime n&apos;est pas disponible
            {explication.code === "presentation"
              ? " : une prime de présentation ne se compte pas en Journées."
              : "."}
          </p>
        )
      ) : null}
    </>
  );
  const enBas = (
    <>
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        {aDesNiveaux && challengesEspaceActifs()
          ? "Avant la validation, le nouvel espace de l'apporteur peut déjà afficher « Prime enregistrée »."
          : "Rien n'est montré à l'apporteur avant la validation."}{" "}
        Après la validation, la ligne « Prime exceptionnelle » apparaît dans l&apos;espace quand son
        autofacture est établie. Une prime due sans avenant y apparaît aussi : la personne lit
        qu&apos;elle doit vous envoyer sa facture.{" "}
        {emailPrimeValideeActif()
          ? "Un e-mail la prévient à la validation."
          : "Aucun e-mail ne la prévient."}
      </p>
      {peutDecider && paliers && challenge.statut !== "brouillon" ? (
        <>
          <p>
            <Link
              href={`${retour}/${id}/primes?simulation=1`}
              className="inline-block min-h-[44px] content-center underline"
            >
              Qui toucherait quoi aujourd&apos;hui ?
            </Link>
          </p>
          {simulation ? <SimulationPrimes s={simulation} noms={nomsSimules} /> : null}
          {candidatsLisibles ? (
            <CreerPrimeALaMain challengeId={id} apporteurs={candidats} />
          ) : (
            <p role="alert">La liste des apporteurs n&apos;a pas pu être lue.</p>
          )}
        </>
      ) : null}
    </>
  );
  if (consoleDessinActif()) {
    return (
      <VuePrimesDessin
        enTete={enTete}
        enBas={enBas}
        cartes={lignes.map((l) => ({
          id: l.id,
          nom: l.nom || "Apporteur",
          precision: l.precision,
          aValider: l.statut === "a_valider" || l.complement !== null,
          aValiderCents: l.statut === "a_valider" ? l.montantCents : 0,
          montantCents: l.montantCents,
          complementCents: l.complement?.montantCents ?? null,
          corrige: l.corrige,
          nbJournees: l.nbJournees,
          atteintLe: l.atteintLe,
          niveau: l.niveau,
          etat: colonnes[colonnes.length - 1]!.cell(l),
          enLot: enLot.has(l.id) ? (
            <CaseDuLot
              id={l.id}
              nom={l.nom || "Apporteur"}
              nbJournees={l.nbJournees}
              montantCents={l.montantCents}
            />
          ) : null,
          gestes: peutDecider ? gestesDe(l) : null,
          verifiable: phraseVerifiable(l.id),
          ouvert: sp.prime === l.id,
        }))}
      />
    );
  }
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      {enTete}
      <AdminCard as="section">
        <AdminTable
          columns={
            enLot.size > 0
              ? [
                  // À côté du nom : sur téléphone, on voit qui l'on coche.
                  ...colonnes.slice(0, 1),
                  {
                    key: "lot",
                    header: "En lot",
                    cell: (l: LignePrime) =>
                      enLot.has(l.id) ? (
                        <CaseDuLot
                          id={l.id}
                          nom={l.nom || "Apporteur"}
                          nbJournees={l.nbJournees}
                          montantCents={l.montantCents}
                        />
                      ) : null,
                  },
                  ...colonnes.slice(1),
                  ...(paliers ? colonnesDesPaliers : []),
                ]
              : paliers
                ? [...colonnes, ...colonnesDesPaliers]
                : colonnes
          }
          rows={lignes}
          getRowId={(l) => l.id}
          caption="Primes à valider ou à refuser"
          cartesSousLg
          // Les libellés masqués restent dans le tableau : sans cela, la page déborde sur téléphone.
          className="relative"
          emptyState={<p>Aucune prime pour ce challenge.</p>}
          {...(peutDecider ? { rowAction: gestesDe } : {})}
        />
      </AdminCard>
      {enBas}
    </div>
  );
}
