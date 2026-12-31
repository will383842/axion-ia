/**
 * Réseau d'apporteurs (démarrage manuel) — TOUS les e-mails partent d'ici.
 *
 * Les noms de gabarit sont écrits EN TOUTES LETTRES : le catalogue des e-mails
 * (`server/email/apercu/catalogue.spec.ts`) retrouve l'émetteur d'un gabarit à son nom
 * littéral dans le fichier qui appelle `enqueueEmail`.
 *
 * `apercu()` vit dans `./apercu-envoi` (qui importe `server-only`) : ce module-ci est chargé par
 * le worker (tsx, hors de Next) et ne doit rien importer qui en dépende (Sentry AXION-IA-25).
 */

import {
  avecLienEspaceRecalcule,
  jobIdSansDeuxPoints,
  resultatDeLEnfilage,
  retirerEnvoiEchoue,
  type ResultatEnvoi,
} from "@/server/email/envoi-monde";
import { enqueueEmail } from "@/server/queue/queues";
import type { EmailJobName } from "@/server/queue/types";

import { appliquerModele } from "./modeles-emails";
import { signalerErreurReseau } from "./signaler";
import { prisma } from "@/lib/prisma";
import { urlDossier } from "./jeton";
import { GABARITS_ARGENT, argentEnJeu, retraitDe } from "./retrait";
import { CLE_PAGES_EXEMPLE, lienPageExemple } from "@/lib/equipe/page-exemple";
import { SITE_URL } from "@/lib/site-url";

export type GabaritApporteur =
  | "demande-appel-offre"
  | "demande-appel-coordonnees"
  | "demande-appel-rappel-offre"
  | "demande-appel-question-declaration"
  | "demande-appel-decision-declaration"
  | "demande-appel-rappeler"
  | "demande-appel-delai-fini"
  | "demande-appel-reservee"
  | "demande-appel-reponse"
  | "demande-appel-attribuee"
  | "apporteur-dossier-lien"
  | "apporteur-dossier-a-completer"
  | "apporteur-pieces-a-renvoyer"
  | "apporteur-dossier-refuse"
  | "apporteur-dossier-a-verifier"
  | "apporteur-dossier-recu"
  | "apporteur-kbis-a-deposer"
  | "apporteur-photo-a-refaire"
  | "apporteur-page-precisions"
  | "apporteur-page-refusee"
  | "apporteur-page-en-ligne"
  | "apporteur-page-invitation"
  | "apporteur-commission-suspension"
  | "apporteur-regime-tva"
  | "apporteur-manquement"
  | "apporteur-resiliation-notifiee"
  | "apporteur-resiliation-effective"
  | "apporteur-commission-avoir-client"
  | "apporteur-non-commissionne"
  | "apporteur-contrat-signe"
  | "apporteur-presentation-recue"
  | "apporteur-presentation-recue-rendez-vous"
  | "apporteur-presentation-refusee"
  | "apporteur-presentation-non-retenue"
  | "apporteur-prime-validee"
  | "apporteur-examen-appel-non-retenu"
  | "apporteur-proposition-ecartee"
  | "entreprise-prise-de-contact-apporteur"
  | "apporteur-vigilance"
  | "apporteur-commande-signee"
  | "apporteur-commande-non-attribuee"
  | "apporteur-attribution-confirmee"
  | "apporteur-releve"
  | "apporteur-releve-mensuel"
  | "apporteur-file-attente-premier-rang"
  | "apporteur-virement-fait"
  | "apporteur-lien-espace"
  | "apporteur-demande-avis"
  | "apporteur-accueil"
  // Pages des collaborateurs, bloc c, E4a : livré au worker avant son émetteur E4b.
  | "apporteur-demande-via-page"
  // Demandes gardées (lot L5) : livrés au worker AVANT leurs émetteurs, interrupteurs éteints.
  | "garde-collaborateur-arrivee"
  | "garde-collaborateur-rappel"
  | "garde-collaborateur-reprise"
  | "garde-collaborateur-creneau"
  | "garde-collaborateur-derogation"
  | "garde-collaborateur-annulee"
  | "apporteur-challenge-annonce"
  | "apporteur-declaration-accuse"
  | "apporteur-reservation-j10"
  | "apporteur-reservation-terminee"
  | "apporteur-avenant-propose"
  | "apporteur-avenant-relance"
  | "apporteur-avenant-enregistre"
  | "apporteur-avenant-appel-enregistre"
  | "apporteur-compte-a-confirmer"
  | "apporteur-compte-demande-bloquee"
  | "apporteur-compte-change"
  | "apporteur-compte-refuse"
  | "apporteur-compte-expire"
  | "apporteur-coordonnees-corrigees"
  // Changement d'adresse e-mail (lot 1 du plan 2026-12-12) : livrés au worker AVANT leur émetteur (lot 2).
  | "apporteur-email-a-confirmer"
  | "apporteur-email-alerte-ancienne"
  | "apporteur-email-deja-utilisee"
  | "apporteur-email-change"
  | "apporteur-email-demande-bloquee";

function GABARITS_CHANGEMENT_EMAIL_LISTE(): GabaritApporteur[] {
  return [
    "apporteur-email-a-confirmer",
    "apporteur-email-alerte-ancienne",
    "apporteur-email-deja-utilisee",
    "apporteur-email-change",
    "apporteur-email-demande-bloquee",
  ];
}

function GABARITS_COMPTE_BANCAIRE_LISTE(): GabaritApporteur[] {
  return [
    "apporteur-compte-a-confirmer",
    "apporteur-compte-demande-bloquee",
    "apporteur-compte-change",
    "apporteur-compte-refuse",
    "apporteur-compte-expire",
  ];
}

/**
 * E-mails de SÉCURITÉ du compte bancaire : exclus d'`avecLienEspace` (plan §6.1). Aucun ne porte le
 * lien personnel de l'espace ; le lien neuf part dans un e-mail séparé (`apporteur-lien-espace`).
 */
const GABARITS_SANS_LIEN_ESPACE: ReadonlySet<string> = new Set([
  ...GABARITS_COMPTE_BANCAIRE_LISTE(),
  // Correction de l'adresse e-mail depuis la console : aucun lien personnel non plus.
  "apporteur-coordonnees-corrigees",
  // Changement d'adresse e-mail : aucun lien personnel non plus (liens signés propres, plan 2026-12-12).
  ...GABARITS_CHANGEMENT_EMAIL_LISTE(),
]);

export const GABARITS_APPORTEUR: readonly GabaritApporteur[] = [
  "apporteur-dossier-lien",
  "apporteur-dossier-a-completer",
  "apporteur-pieces-a-renvoyer",
  "apporteur-dossier-refuse",
  // « apporteur-dossier-a-verifier » n'y est PAS (relecture de a1, 08/10) : c'est l'alerte
  // INTERNE envoyée à Williams, pas un e-mail à l'apporteur — elle ne se coupe jamais.
  "apporteur-dossier-recu",
  "apporteur-kbis-a-deposer",
  "apporteur-photo-a-refaire",
  // Réponse à une démarche de la personne (« Ma page ») : pas une sollicitation ; jamais à une fiche retirée.
  "apporteur-page-precisions",
  "apporteur-page-refusee",
  "apporteur-page-en-ligne",
  "apporteur-page-invitation",
  "apporteur-commission-suspension",
  "apporteur-regime-tva",
  "apporteur-manquement",
  "apporteur-resiliation-notifiee",
  "apporteur-resiliation-effective",
  "apporteur-commission-avoir-client",
  "apporteur-non-commissionne",
  "apporteur-contrat-signe",
  "apporteur-presentation-recue",
  "apporteur-presentation-recue-rendez-vous",
  "apporteur-presentation-refusee",
  "apporteur-presentation-non-retenue",
  "apporteur-examen-appel-non-retenu",
  "apporteur-proposition-ecartee",
  "entreprise-prise-de-contact-apporteur",
  "apporteur-vigilance",
  "apporteur-commande-signee",
  "apporteur-commande-non-attribuee",
  "apporteur-attribution-confirmee",
  "apporteur-releve",
  "apporteur-releve-mensuel",
  "apporteur-file-attente-premier-rang",
  "apporteur-virement-fait",
  "apporteur-prime-validee",
  // Avenant 2.8 (lot S4, #2512) : gabarits livrés au worker AVANT leur émetteur (lot S3).
  "apporteur-avenant-propose",
  "apporteur-avenant-relance",
  "apporteur-avenant-enregistre",
  "apporteur-avenant-appel-enregistre",
  "apporteur-lien-espace",
  // Chantier Avis (L8) : demande d'avis à un collaborateur ; le service L8 enfile directement.
  "apporteur-demande-avis",
  // Accueil après la contresignature (lot 11-C2).
  "apporteur-accueil",
  // Annonce d'une prime exceptionnelle (A2) : livrée au worker AVANT son émetteur (A3).
  "apporteur-challenge-annonce",
  // Réservation d'une entreprise (lot 2 de la déclaration) : livrés au worker AVANT leurs émetteurs, interrupteur éteint.
  "apporteur-declaration-accuse",
  "apporteur-reservation-j10",
  "apporteur-reservation-terminee",
  // Demandes gardées (lot L5) : le lien d'espace est posé par `envoyer`.
  "garde-collaborateur-arrivee",
  "garde-collaborateur-rappel",
  "garde-collaborateur-reprise",
  "garde-collaborateur-creneau",
  "garde-collaborateur-derogation",
  "garde-collaborateur-annulee",
  // Changement de compte bancaire (lot 4 du plan changement d'IBAN) : jamais de repli (`gabaritRepli`), voir §6.1.
  ...GABARITS_COMPTE_BANCAIRE_LISTE(),
  // Correction des coordonnées depuis la console : jamais de repli non plus (un repli dirait faux).
  "apporteur-coordonnees-corrigees",
  // Changement d'adresse e-mail : jamais de repli non plus ; livrés AVANT leur émetteur (lot 2).
  ...GABARITS_CHANGEMENT_EMAIL_LISTE(),
];

export interface EnvoiApporteur {
  gabarit: GabaritApporteur;
  destinataire: string;
  payload: Record<string, unknown>;
  /** Traçabilité (EmailLog) : l'apporteur ou la présentation concernés. */
  entityType: "ApporteurReseau" | "PresentationEntreprise";
  entityId: string;
  /** Clé d'idempotence : un même envoi n'est jamais doublé. */
  jobId?: string;
  /** Délai avant l'envoi (ms) : étale une vague sous le plafond horaire ; déclaré, donc jamais « bloqué ». */
  delaiMs?: number;
  attachments?: Array<{
    filename: string;
    r2Key: string;
    contentType?: string;
    facultative?: boolean;
  }>;
}

// Fonctions communes du module d'envoi « monde » (FAC-1) : ré-exportées, jamais recopiées.
export { avecTexteLibre, retirerEnvoiEchoue } from "@/server/email/envoi-monde";
export type { ResultatEnvoi };

/**
 * Gabarits que reçoit l'APPORTEUR lui-même (et non une entreprise) : ce sont eux qui
 * s'arrêtent quand il est retiré, sauf ceux liés à l'argent (`GABARITS_ARGENT`).
 */
const GABARITS_VERS_L_APPORTEUR: ReadonlySet<string> = new Set([
  "apporteur-dossier-lien",
  "apporteur-dossier-a-completer",
  "apporteur-pieces-a-renvoyer",
  "apporteur-dossier-refuse",
  // « apporteur-dossier-a-verifier » n'y est PAS (relecture de a1, 08/10) : c'est l'alerte
  // INTERNE envoyée à Williams, pas un e-mail à l'apporteur — elle ne se coupe jamais.
  "apporteur-dossier-recu",
  "apporteur-kbis-a-deposer",
  "apporteur-photo-a-refaire",
  // Réponse à une démarche de la personne (« Ma page ») : pas une sollicitation ; jamais à une fiche retirée.
  "apporteur-page-precisions",
  "apporteur-page-refusee",
  "apporteur-page-en-ligne",
  // Sollicitation facultative ; jamais à une fiche retirée.
  "apporteur-page-invitation",
  "apporteur-commission-suspension",
  "apporteur-regime-tva",
  "apporteur-manquement",
  "apporteur-resiliation-notifiee",
  "apporteur-resiliation-effective",
  "apporteur-commission-avoir-client",
  "apporteur-non-commissionne",
  "apporteur-contrat-signe",
  "apporteur-presentation-recue",
  "apporteur-presentation-recue-rendez-vous",
  "apporteur-presentation-refusee",
  "apporteur-presentation-non-retenue",
  "apporteur-examen-appel-non-retenu",
  "apporteur-proposition-ecartee",
  "apporteur-vigilance",
  "apporteur-commande-signee",
  "apporteur-commande-non-attribuee",
  "apporteur-attribution-confirmee",
  "apporteur-releve",
  "apporteur-releve-mensuel",
  "apporteur-file-attente-premier-rang",
  "apporteur-virement-fait",
  "apporteur-prime-validee",
  // Avenant 2.8 (lot S4, #2512) : gabarits livrés au worker AVANT leur émetteur (lot S3).
  "apporteur-avenant-propose",
  "apporteur-avenant-relance",
  "apporteur-avenant-enregistre",
  "apporteur-avenant-appel-enregistre",
  // Chantier Avis (L8) : sollicitation d'un collaborateur du réseau, jamais d'une fiche retirée.
  "apporteur-demande-avis",
  "apporteur-accueil",
  // Pages des collaborateurs, bloc c, E4a : livré au worker avant son émetteur E4b.
  "apporteur-demande-via-page",
  // Annonce d'une prime exceptionnelle (A2) : information à l'apporteur sous contrat, jamais à une fiche retirée.
  "apporteur-challenge-annonce",
  // Réservation d'une entreprise : information à l'apporteur sous contrat, jamais à une fiche retirée.
  "apporteur-declaration-accuse",
  "apporteur-reservation-j10",
  "apporteur-reservation-terminee",
  // Demandes gardées (lot L5) : information à l'apporteur sous contrat, jamais à une fiche retirée.
  "garde-collaborateur-arrivee",
  "garde-collaborateur-rappel",
  "garde-collaborateur-reprise",
  "garde-collaborateur-creneau",
  "garde-collaborateur-derogation",
  "garde-collaborateur-annulee",
  // Règle « appel réel » : information à l'apporteur sous contrat, jamais à une fiche retirée.
  "demande-appel-offre",
  "demande-appel-coordonnees",
  "demande-appel-rappel-offre",
  "demande-appel-question-declaration",
  "demande-appel-decision-declaration",
  "demande-appel-rappeler",
  "demande-appel-delai-fini",
  "demande-appel-reservee",
  "demande-appel-reponse",
  "demande-appel-attribuee",
  // « apporteur-lien-espace » n'y est PAS (2026-10-09) : envoyé à SA demande depuis
  // « Retrouver mon espace », qui décide lui-même qui le reçoit (fiche retirée comprise,
  // pour qu'elle puisse encore déposer ses attestations).
]);

/** L'apporteur concerné par un envoi : l'entité elle-même, ou celui de la présentation. */
async function apporteurDeLEnvoi(e: EnvoiApporteur): Promise<string | null> {
  if (e.entityType === "ApporteurReseau") return e.entityId;
  const pr = await prisma.presentationEntreprise.findUnique({
    where: { id: e.entityId },
    select: { apporteurId: true },
  });
  return pr?.apporteurId ?? null;
}

/**
 * « Ouvrir mon espace » (décision de Will, 2026-10-09) : chaque e-mail adressé à l'apporteur
 * porte son lien personnel, que le gabarit de base affiche en bas de la carte. Le dernier
 * e-mail reçu suffit donc à retrouver son espace. Jamais pour un dossier refusé ou résilié
 * (le lien mène à une page neutre ; vérifié sur la FICHE, pas seulement sur le gabarit) ni
 * pour un apporteur RETIRÉ du réseau (relecture sécurité, a1 :
 * le retrait change la version du lien pour le couper — on ne le recalcule pas) ;
 * fail-soft : sans lien, l'e-mail part tel quel. Le lien est TOUJOURS recalculé ici : un
 * `lienEspace` reçu dans le payload est retiré ou écrasé, jamais repris (relecture de #1408).
 */
export async function avecLienEspace(e: EnvoiApporteur): Promise<Record<string, unknown>> {
  return avecLienEspaceRecalcule(e.payload, async () => {
    if (GABARITS_SANS_LIEN_ESPACE.has(e.gabarit)) return null;
    if (!GABARITS_VERS_L_APPORTEUR.has(e.gabarit) || e.gabarit === "apporteur-dossier-refuse") {
      return null;
    }
    const apporteurId = await apporteurDeLEnvoi(e);
    if (!apporteurId || (await retraitDe(apporteurId))) return null;
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { versionLien: true, statut: true, refuseAt: true, resilieAt: true },
    });
    if (!a || a.statut === "refuse") return null;
    // Résilié (lot L1b, B1 bis) : le lien n'existe que pour les e-mails liés à l'argent, tant que de
    // l'argent est en jeu (mode restreint de la page) ; sinon page neutre, donc pas de lien.
    if (a.statut === "resilie" || a.resilieAt) {
      if (!GABARITS_ARGENT.has(e.gabarit) || !(await argentEnJeu(apporteurId))) return null;
    } else if (a.refuseAt) {
      return null;
    }
    return urlDossier(apporteurId, a.versionLien);
  });
}

export async function envoyer(e: EnvoiApporteur): Promise<ResultatEnvoi> {
  try {
    // 🔴 Retiré du réseau (2026-10-07) : seuls les e-mails liés à l'ARGENT lui parviennent
    // encore (commande signée, relevé, vigilance, virement) ; ils pointent vers le mode
    // restreint de sa page. Tous les autres s'arrêtent ICI, quel que soit l'appelant.
    if (GABARITS_VERS_L_APPORTEUR.has(e.gabarit) && !GABARITS_ARGENT.has(e.gabarit)) {
      const apporteurId = await apporteurDeLEnvoi(e);
      if (apporteurId && (await retraitDe(apporteurId))) return "fiche-retiree";
    }
    const jobId = jobIdSansDeuxPoints(e.jobId);
    if (jobId) await retirerEnvoiEchoue(jobId);
    // Modèle modifié en console (objet + texte) : s'applique aux envois automatiques comme aux
    // manuels ; un texte ou un objet posé à la main l'emporte. Sans modèle : charge inchangée.
    const payload = await avecLienEspace({ ...e, payload: await appliquerModele(e) });
    const r = await enqueueEmail(e.gabarit as EmailJobName, e.destinataire, "fr", payload, {
      entityType: e.entityType,
      entityId: e.entityId,
      ...(jobId ? { jobId } : {}),
      ...(e.delaiMs && e.delaiMs > 0 ? { delayMs: e.delaiMs } : {}),
      ...(e.attachments ? { attachments: e.attachments } : {}),
    });
    return resultatDeLEnfilage(r);
  } catch (err) {
    // Nom de l'erreur seulement : le message d'un relais ou d'une file peut citer l'adresse du
    // destinataire ou le lien personnel du dossier, qui ne doivent jamais partir vers Sentry.
    signalerErreurReseau(
      `envoi ${e.gabarit}`,
      new Error(err instanceof Error ? err.name : "Erreur"),
    );
    return "indisponible";
  }
}

/**
 * Clé d'idempotence de « Votre commission est virée » : une par lot d'autofactures
 * virées ensemble. Triée, donc stable quel que soit l'ordre des numéros.
 */
export function jobIdVirementFait(numeros: readonly string[]): string {
  return `apporteur-virement-fait-${[...numeros].sort().join("-")}`;
}

/**
 * « Votre commission est virée » — envoyé à l'apporteur quand Williams clique
 * « Virement fait » dans la console. Texte non modifiable ; aucune date d'arrivée promise.
 */
export async function envoyerConfirmationVirement(e: {
  apporteurId: string;
  destinataire: string;
  contactName: string;
  montant: string;
  numeros: readonly string[];
  /** Ce qu'on écrit à la personne quand ce n'est pas `numeros` (facture reçue d'elle). */
  numerosAffiches?: readonly string[];
  dateVirement: string;
  /** Lot 7 : les 4 derniers caractères du compte payé (facultatif : un ancien worker l'ignore). */
  compteFin?: string;
  /** Vrai : le virement ne porte que des primes. */
  prime?: boolean;
}): Promise<ResultatEnvoi> {
  const affiches = e.numerosAffiches ?? e.numeros;
  const numeros =
    affiches.length === 0
      ? null
      : affiches.length > 1
        ? `n° ${affiches.join(", n° ")}`
        : `n° ${affiches[0]}`;
  return envoyer({
    gabarit: "apporteur-virement-fait",
    destinataire: e.destinataire,
    entityType: "ApporteurReseau",
    entityId: e.apporteurId,
    jobId: jobIdVirementFait(e.numeros),
    payload: {
      contactName: e.contactName,
      montant: e.montant,
      ...(numeros ? { numeros } : {}),
      dateVirement: e.dateVirement,
      ...(e.compteFin ? { compteFin: e.compteFin } : {}),
      ...(e.prime ? { prime: true } : {}),
    },
  });
}

/**
 * « Votre photo est à refaire » (lot 39, PR 6) — envoyé à l'apporteur quand un administrateur refuse la photo
 * de sa page « Équipe ». Le motif est une phrase de la liste fermée (`CRITERES_PHOTO`), déjà rédigée ; la clé
 * d'idempotence porte la date du refus, pour qu'un second refus (après une nouvelle photo) reparte.
 */
export async function envoyerPhotoARefaire(e: {
  apporteurId: string;
  destinataire: string;
  prenom: string;
  motif: string;
  refuseLe: Date;
  /** Différé (ms) : un seul e-mail par jour avec « précisions » (B6b). */
  delaiMs?: number;
}): Promise<ResultatEnvoi> {
  return envoyer({
    gabarit: "apporteur-photo-a-refaire",
    destinataire: e.destinataire,
    entityType: "ApporteurReseau",
    entityId: e.apporteurId,
    jobId: `apporteur-photo-a-refaire-${e.apporteurId}-${e.refuseLe.getTime()}`,
    payload: { prenom: e.prenom, motif: e.motif },
    ...(e.delaiMs && e.delaiMs > 0 ? { delaiMs: e.delaiMs } : {}),
  });
}

/**
 * « Votre page est en ligne » (#6, PUB-1b) — seul émetteur du gabarit `apporteur-page-en-ligne`. Une mise en file par
 * mise en ligne : la clé d'idempotence porte la fiche et `validatedAt` (une republication repart). `gabaritRepli` :
 * gabarit ancien, rendu sans lien à jeton, qui reste vrai. « Signaler une correction » et « Retirer ma page » passent
 * par `lienEspace` (ajouté par `avecLienEspace`) : aucun lien à jeton nouveau dans la charge.
 */
export async function envoyerPageEnLigne(e: {
  apporteurId: string;
  memberId: string;
  destinataire: string;
  prenom: string;
  slug: string;
  validatedAt: Date;
  modifieeSurLeFond: boolean;
  informationDemandes: "aucune" | "sans_avenant" | "avec_avenant";
}): Promise<ResultatEnvoi> {
  return envoyer({
    gabarit: "apporteur-page-en-ligne",
    destinataire: e.destinataire,
    entityType: "ApporteurReseau",
    entityId: e.apporteurId,
    jobId: `apporteur-page-en-ligne-${e.memberId}-${e.validatedAt.getTime()}`,
    payload: {
      prenom: e.prenom,
      adresse: `${SITE_URL}/fr/equipe/${e.slug}`,
      modifieeSurLeFond: e.modifieeSurLeFond,
      informationDemandes: e.informationDemandes,
      gabaritRepli: "equipe-page-en-ligne",
    },
  });
}

/**
 * « Votre page : quelques précisions possibles » (#4, B6b) : les motifs partent DÉJÀ rédigés (liste fermée
 * `MOTIFS_PRECISIONS_PAGE`), avec, s'il y en a un, le mot de Williams et la phrase de la photo à refaire.
 * Clé d'idempotence : un envoi par apporteur et par jour.
 */
export async function envoyerEmailPrecisionsPage(e: {
  apporteurId: string;
  destinataire: string;
  prenom: string;
  motifs: string[];
  texteLibre?: string;
  photoMotif?: string;
  jobId: string;
  delaiMs?: number;
}): Promise<ResultatEnvoi> {
  return envoyer({
    gabarit: "apporteur-page-precisions",
    destinataire: e.destinataire,
    entityType: "ApporteurReseau",
    entityId: e.apporteurId,
    jobId: e.jobId,
    payload: {
      prenom: e.prenom,
      motifs: e.motifs,
      ...(e.texteLibre ? { texteLibre: e.texteLibre } : {}),
      ...(e.photoMotif ? { photoMotif: e.photoMotif } : {}),
    },
    ...(e.delaiMs && e.delaiMs > 0 ? { delaiMs: e.delaiMs } : {}),
  });
}

/**
 * « Votre page : elle n'a pas été retenue en l'état » : un administrateur refuse la fiche d'un apporteur dans la
 * console. Une clé d'idempotence par refus (fiche + `updatedAt` de la fiche refusée) : un double clic n'envoie
 * qu'un e-mail, un second refus après une nouvelle demande repart. `gabaritRepli` : `apporteur-page-precisions`
 * (le mot passe en `texteLibre`, une phrase de motif lui sert de liste), qui reste vrai pour un worker antérieur.
 */
export async function envoyerEmailPageRefusee(e: {
  apporteurId: string;
  memberId: string;
  destinataire: string;
  prenom: string;
  note: string;
  refuseLe: Date;
}): Promise<ResultatEnvoi> {
  return envoyer({
    gabarit: "apporteur-page-refusee",
    destinataire: e.destinataire,
    entityType: "ApporteurReseau",
    entityId: e.apporteurId,
    jobId: `apporteur-page-refusee-${e.memberId}-${e.refuseLe.getTime()}`,
    payload: {
      prenom: e.prenom,
      note: e.note,
      motifs: ["Votre page n'a pas été retenue en l'état."],
      texteLibre: e.note,
      gabaritRepli: "apporteur-page-precisions",
    },
  });
}

/**
 * Lien de la page d'exemple (EXEMPLE-1), lu SANS `server-only` : ce module est chargé par le worker (tsx).
 * Même condition de « page servable » que `conditionPagePubliee` (`src/server/equipe/page-exemple-serveur.ts`).
 * Une erreur de lecture rend le lien par défaut : elle ne bloque jamais l'envoi.
 */
async function lienExempleDeLInvitation(): Promise<string> {
  return lienPageExemple(
    {
      slugs: async () => {
        const ligne = await prisma.siteSetting.findUnique({
          where: { key: CLE_PAGES_EXEMPLE },
          select: { value: true },
        });
        const v = ligne?.value as { slugs?: unknown } | null | undefined;
        return v && typeof v === "object" && Array.isArray(v.slugs) ? (v.slugs as string[]) : [];
      },
      estPublie: async (slug) =>
        (await prisma.teamMember.findFirst({
          where: {
            slug,
            status: "publie",
            erasureRequestedAt: null,
            publicationConsentAt: { not: null },
          },
          select: { id: true },
        })) !== null,
    },
    true,
  );
}

/**
 * « Inviter à créer sa page » (#1), ses rappels (#2) et « Demander le nouvel accord » (#5) : une sollicitation
 * facultative, jamais plus d'une par jour (la clé d'idempotence est posée par l'appelant). Le lien de la page
 * d'exemple accompagne l'invitation et les rappels, jamais le nouvel accord.
 */
export async function envoyerEmailInvitationPage(e: {
  apporteurId: string;
  destinataire: string;
  prenom: string;
  variante: "invitation" | "accord_v2";
  rappel: 0 | 1 | 2;
  jobId: string;
  /** Différé (ms) : l'envoi automatique étale ses invitations (B3b). */
  delaiMs?: number;
}): Promise<ResultatEnvoi> {
  let lienExemple: string | undefined;
  if (e.variante === "invitation") {
    try {
      lienExemple = await lienExempleDeLInvitation();
    } catch {
      lienExemple = undefined;
    }
  }
  return envoyer({
    gabarit: "apporteur-page-invitation",
    destinataire: e.destinataire,
    entityType: "ApporteurReseau",
    entityId: e.apporteurId,
    jobId: e.jobId,
    payload: {
      prenom: e.prenom,
      variante: e.variante,
      rappel: e.rappel,
      ...(lienExemple ? { lienExemple } : {}),
    },
    ...(e.delaiMs && e.delaiMs > 0 ? { delaiMs: e.delaiMs } : {}),
  });
}
