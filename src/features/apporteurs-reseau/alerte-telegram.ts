// Réseau d'apporteurs : alertes Telegram dans les salons DÉDIÉS « Apporteurs »
// (`TELEGRAM_CHAT_ID_APPORTEURS`, signature/contresignature) et « Entreprise présentée
// par apporteur » (`TELEGRAM_CHAT_ID_PRESENTATIONS`), deux salons DISTINCTS.
// Variable absente = rien n'est envoyé, sans erreur.
// Et « 💬 Message apporteur » (`TELEGRAM_CHAT_ID_MESSAGES_APPORTEURS`) : une demande d'aide
// envoyée depuis l'espace ; ce salon a un repli (commercial-memo…), il n'est jamais muet.
//
// 🔑 FAIL-SOFT : ces fonctions ne lèvent JAMAIS. Une signature ou une contresignature déjà
// actée ne doit pas échouer parce que Telegram est muet.
//
// 🔴 Aucun nom complet ne part : prénom + initiale du nom (règle du dépôt pour Telegram,
// verrouillée par `telegram-sans-donnees-personnelles.spec.ts`), jamais d'e-mail ni de téléphone.
//
// Idempotence : une clé Redis par fait (même horodatage que l'alerte e-mail pour la signature,
// une fois par apporteur pendant 7 jours pour la contresignature), libérée si l'envoi échoue.

import * as Sentry from "@sentry/nextjs";

import { sendTelegramRaw } from "@/server/notifications/channels/telegram";
import {
  conclureEnvoi,
  isDuplicate,
  libererDedup,
  libererEnvoi,
  reserverEnvoi,
} from "@/server/notifications/dedup";
import { prenomEtInitiale } from "@/server/notifications/personne";
import { adminPath } from "@/lib/admin-path";
import { SITE_URL } from "@/lib/site-url";
import { resolveTelegramTarget, type TelegramGroup } from "@/server/notifications/routing";

const CATEGORIE_DEDUP = "apporteurs-telegram";
const TTL_DEDUP_SEC = 7 * 86400;

type Statut = "envoye" | "deja_envoye" | "non_configure" | "echec";

async function alerter(
  cle: string,
  texte: string,
  etape: string,
  groupe: TelegramGroup = "apporteurs",
): Promise<Statut> {
  let dedupPose = false;
  try {
    const cible = resolveTelegramTarget(groupe);
    if (!cible) return "non_configure";
    if (await isDuplicate(CATEGORIE_DEDUP, cle, TTL_DEDUP_SEC)) return "deja_envoye";
    dedupPose = true;
    const ok = await sendTelegramRaw({
      text: texte,
      brut: true,
      silent: false,
      sansApercuLien: true,
      chatId: cible.chatId,
      botToken: cible.botToken,
    });
    if (!ok) {
      await libererDedup(CATEGORIE_DEDUP, cle);
      return signaler(etape, "echec");
    }
    return "envoye";
  } catch {
    if (dedupPose) {
      try {
        await libererDedup(CATEGORIE_DEDUP, cle);
      } catch {
        // La clé expirera d'elle-même.
      }
    }
    return signaler(etape, "echec");
  }
}

/**
 * Une demande `appel_v4` vient d'être proposée à un apporteur dont l'état au registre public n'est pas connu (aucun
 * contrôle enregistré, ou un contrôle « introuvable ») : l'équipe vérifie. Salon « Apporteurs » ; une alerte par
 * apporteur pour la durée de la déduplication. 🔴 Aucune donnée personnelle : le lien de la console seulement.
 */
export function alerterRegistreApporteurInconnu(e: {
  apporteurId: string;
  lienConsole: string;
}): Promise<Statut> {
  return alerter(
    `appel-registre-inconnu-${e.apporteurId}`,
    `🔎 Une demande a été proposée à un apporteur dont l'état au registre public n'est pas connu : à vérifier. ${e.lienConsole}`,
    "appel-registre-inconnu",
    "apporteurs",
  );
}

/**
 * Un avenant de contrat vient d'être accepté : il ne prend effet qu'au clic « Enregistrer l'acceptation » de la
 * console. Salon « Apporteurs » ; 🔴 aucune donnée personnelle : le lien de la console seulement. Une par avenant.
 */
export function alerterAvenantAccepte(e: {
  avenantId: string;
  lienConsole: string;
}): Promise<Statut> {
  return alerter(
    `avenant-accepte-${e.avenantId}`,
    `📄 Un avenant de contrat a été accepté : à enregistrer pour qu'il prenne effet. ${e.lienConsole}`,
    "avenant-accepte",
    "apporteurs",
  );
}

/**
 * L'acceptation de l'avenant « option d'appel » a été refusée parce que le contrat en vigueur n'est plus celui du
 * texte proposé : la console doit refaire la proposition. Salon « Apporteurs » ; 🔴 aucune donnée personnelle : le
 * lien de la console seulement. Une alerte par apporteur pour la durée de la déduplication.
 */
export function alerterAvenantAppelContratChange(e: {
  apporteurId: string;
  lienConsole: string;
}): Promise<Statut> {
  return alerter(
    `avenant-appel-contrat-change-${e.apporteurId}`,
    `📄 Une personne a voulu accepter l'avenant « option d'appel », mais son contrat a changé depuis la proposition : refaites la proposition. ${e.lienConsole}`,
    "avenant-appel-contrat-change",
    "apporteurs",
  );
}

/**
 * La première mise en file de la confirmation de l'avenant « option d'appel » a échoué : l'avenant ne prend pas
 * effet tant qu'elle n'est pas partie. Salon « 🔧 Technique » (groupe `system`) ; 🔴 le lien de la console seulement.
 */
export function alerterAvenantAppelMiseEnFileEchouee(e: {
  ligneId: string;
  lienConsole: string;
}): Promise<Statut> {
  return alerter(
    `avenant-appel-mise-en-file-${e.ligneId}`,
    `⚠️ La confirmation de l'avenant « option d'appel » n'a pas pu être mise en file : l'avenant ne prend pas effet. Console, fiche de l'apporteur, « Renvoyer la confirmation ». ${e.lienConsole}`,
    "avenant-appel-mise-en-file",
    "system",
  );
}

/**
 * Une demande venue de la page d'un collaborateur est en base (Submission) mais sa ligne
 * `team_member_demandes` n'a pas pu être écrite : à rattraper à la main.
 * Salon « Incidents » ; 🔴 aucune donnée personnelle, l'identifiant de la Submission seulement.
 */
export function alerterDemandeARattraper(submissionId: string): Promise<Statut> {
  return alerter(
    `demande-page-a-rattraper-${submissionId}`,
    `⚠️ Demande d'une page collaborateur à rattraper : la ligne n'est pas écrite. Submission ${submissionId}`,
    "demande-page-a-rattraper",
    "incidents",
  );
}

/** Résultat d'une alerte urgente (clés « en cours » / « envoyé »). */
export type StatutUrgent =
  | "envoye"
  | "deja_envoye"
  | "en_cours"
  | "non_configure"
  | "echec"
  /** Redis indisponible et `refuserSansGarde` demandé : rien n'est parti. */
  | "sans_garde";

const CATEGORIE_URGENTE = "alerte-urgente";

/**
 * Alerte URGENTE, qui ne doit pas se perdre si le worker s'arrête entre la pose de la clé et l'envoi :
 * clé « en cours » (120 s) puis clé « envoyé » (7 jours) posée seulement après succès. Ne lève jamais.
 * Un doublon est possible si l'arrêt survient entre l'envoi et la confirmation (la clé « en cours » expire, l'alerte
 * repart) ou si Redis est indisponible ; jamais une perte.
 * `silencieux` : false par défaut (l'alerte sonne). `non_configure` et `echec` sont signalés (journal + Sentry,
 * niveau erreur) : l'appelant urgent doit les traiter comme un échec visible. Aucune donnée personnelle au journal.
 * `refuserSansGarde` : si Redis est indisponible (aucune clé ne peut dire ce qui est parti), rien n'est envoyé et le
 * résultat est `sans_garde` ; l'appelant décide alors s'il envoie quand même (jamais par défaut).
 */
export async function alerterUrgent(e: {
  cle: string;
  /** Un texte, ou une fonction lue APRÈS la réservation (pas de travail pour une alerte déjà partie ou en cours). */
  texte: string | (() => string | Promise<string>);
  etape: string;
  groupe?: TelegramGroup;
  silencieux?: boolean;
  refuserSansGarde?: boolean;
}): Promise<StatutUrgent> {
  let reservation: Awaited<ReturnType<typeof reserverEnvoi>> | null = null;
  try {
    const cible = resolveTelegramTarget(e.groupe ?? "apporteurs");
    if (!cible) return signalerUrgent(e.etape, "non_configure");
    reservation = await reserverEnvoi(CATEGORIE_URGENTE, e.cle);
    if (reservation.etat === "deja_envoye" || reservation.etat === "en_cours") {
      return reservation.etat;
    }
    if (reservation.etat === "sans_garde" && e.refuserSansGarde) return "sans_garde";
    const texte = typeof e.texte === "function" ? await e.texte() : e.texte;
    const ok = await sendTelegramRaw({
      text: texte,
      brut: true,
      silent: e.silencieux ?? false,
      sansApercuLien: true,
      chatId: cible.chatId,
      botToken: cible.botToken,
    });
    if (!ok) {
      await libererEnvoi(reservation);
      return signalerUrgent(e.etape, "echec");
    }
    await conclureEnvoi(reservation);
    return "envoye";
  } catch {
    if (reservation) {
      try {
        await libererEnvoi(reservation);
      } catch {
        // Expirera d'elle-même.
      }
    }
    return signalerUrgent(e.etape, "echec");
  }
}

function signalerUrgent(etape: string, resultat: "non_configure" | "echec"): StatutUrgent {
  console.error(`[alerte-urgente] alerte Telegram « ${etape} » non partie (${resultat})`);
  try {
    Sentry.captureMessage("alerte urgente Telegram non envoyée", {
      level: "error",
      tags: { service: "alerte-urgente", etape, resultat },
    });
  } catch {
    // Sentry muet : rien d'autre à faire.
  }
  return resultat;
}

/** Journal et Sentry SANS donnée personnelle : l'étape et le résultat seulement. */
function signaler(etape: string, resultat: Statut): Statut {
  console.warn(`[apporteur-dossier] alerte Telegram « ${etape} » non partie`);
  try {
    Sentry.captureMessage("apporteur-dossier : alerte Telegram non envoyée", {
      level: "warning",
      tags: { service: "apporteur-dossier", etape, resultat },
    });
  } catch {
    // Sentry muet : rien d'autre à faire.
  }
  return resultat;
}

const FORMAT_DATE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const FORMAT_HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** « 05/10/2026 à 14:30 » (heure de Paris), puis « (Paris) » ajouté par l'appelant. */
function dateHeureParis(d: Date): string {
  return `${FORMAT_DATE_PARIS.format(d)} à ${FORMAT_HEURE_PARIS.format(d)}`;
}

/** Signature de l'apporteur. `cleSignature` = la clé d'idempotence de l'alerte e-mail. */
export function alerterSignatureApporteur(e: {
  cleSignature: string;
  prenom: string;
  nom: string;
  lienConsole: string;
}): Promise<Statut> {
  const qui = prenomEtInitiale(e.prenom, e.nom);
  return alerter(
    e.cleSignature,
    `✍️ Un apporteur a signé son contrat : ${qui}. À vérifier puis contresigner : ${e.lienConsole}`,
    "signature",
  );
}

/**
 * Une entreprise déclarée par un apporteur. Salon DÉDIÉ « Entreprise présentée par apporteur »
 * (`TELEGRAM_CHAT_ID_PRESENTATIONS`), séparé du salon des signatures. Une alerte par
 * présentation (clé `presentation-<id>`).
 *
 * 🔴 Prénom + initiale seulement, jamais le nom complet ni une coordonnée.
 */
export function alerterEntreprisePresentee(e: {
  presentationId: string;
  denomination: string;
  /** `null` tant que la fiche n'a pas de ville : rendu « ville inconnue ». */
  ville: string | null;
  recueAt: Date;
  prenom: string;
  nom: string;
  lienConsole: string;
}): Promise<Statut> {
  const qui = prenomEtInitiale(e.prenom, e.nom);
  const ville = e.ville && e.ville.trim() ? e.ville.trim() : "ville inconnue";
  return alerter(
    `presentation-${e.presentationId}`,
    `🏢 Entreprise présentée : ${e.denomination} (${ville}) · par ${qui} · le ${dateHeureParis(e.recueAt)} (Paris) · ${e.lienConsole}`,
    "presentation",
    "presentations",
  );
}

/** Contresignature par Axion réussie. Une alerte par apporteur pendant 7 jours (durée de la clé). */
export function alerterContresignature(e: {
  apporteurId: string;
  prenom: string;
  nom: string;
  /** Résultat de l'envoi de l'e-mail au contrat (« envoye » si parti). */
  envoi: string;
}): Promise<Statut> {
  const qui = prenomEtInitiale(e.prenom, e.nom);
  return alerter(
    `contresignature-${e.apporteurId}`,
    e.envoi === "envoye"
      ? `✅ Contrat contresigné : ${qui}, e-mail et pièces jointes envoyés.`
      : e.envoi === "en-validation"
        ? `✅ Contrat contresigné : ${qui}. L'e-mail est en attente de validation dans la console.`
        : `⚠️ Contrat contresigné : ${qui}, mais l'e-mail n'est PAS parti (${e.envoi}). À relancer depuis la console.`,
    "contresignature",
  );
}

/**
 * Une page « équipe » d'apporteur attend la relecture (lot 39, PR 3). Prénom + initiale seulement ; aucun lien
 * d'espace ni jeton. Une alerte par demande (clé = fiche + minute) : un double clic n'en envoie pas deux.
 */
export function alerterPageEquipeAttendRelecture(e: {
  memberId: string;
  prenom: string;
  nom: string;
}): Promise<Statut> {
  const qui = prenomEtInitiale(e.prenom, e.nom);
  const minute = Math.floor(Date.now() / 60_000);
  return alerter(
    `page-equipe-${e.memberId}-${minute}`,
    `🧑‍💼 Une page équipe attend votre relecture : ${qui} (console, Collaborateurs, À valider).`,
    "page-equipe",
  );
}

/**
 * « Ma page web » (lot 6) : l'équipe d'agents IA n'a pas pu rendre une page « prête » (cause en code court : personne,
 * photo, gabarit, texte, cycles, coût…). Prénom + initiale seulement, jamais d'e-mail ni de texte. Une alerte par
 * fiche et par cause (dédoublonnage existant, 7 jours).
 */
export function alerterPageEquipeBloquee(e: {
  memberId: string;
  prenom: string;
  nom: string;
  cause: string;
}): Promise<Statut> {
  const qui = prenomEtInitiale(e.prenom, e.nom);
  const code = e.cause.replace(/[^a-z0-9_]/g, "").slice(0, 40);
  return alerter(
    `page-equipe-bloquee-${e.memberId}-${code}`,
    `⚠️ Bloquée par l'équipe IA : la page de ${qui} demande votre regard (${code}). Console, Collaborateurs, À valider.`,
    "page-equipe-bloquee",
  );
}

/**
 * Une demande d'aide envoyée depuis l'espace de l'apporteur. Salon « 💬 Message apporteur »,
 * qui SONNE (`silent: false`). Une alerte par demande (clé = fiche + minute) : un double clic
 * n'en envoie pas deux.
 *
 * 🔴 Prénom + initiale, sujet et lien console SEULEMENT : jamais le corps du message, l'e-mail,
 * le téléphone ni le nom complet.
 */
export function alerterDemandeAide(e: {
  apporteurId: string;
  prenom: string;
  nom: string;
  sujet: string;
  lienConsole: string;
}): Promise<Statut> {
  const qui = prenomEtInitiale(e.prenom, e.nom);
  const minute = Math.floor(Date.now() / 60_000);
  return alerter(
    `demande-aide-${e.apporteurId}-${minute}`,
    `💬 Message apporteur : ${qui} · ${e.sujet} · ${e.lienConsole}`,
    "demande-aide",
    "messages-apporteurs",
  );
}

/**
 * A0-01 : la photo d'un apporteur vient d'être publiée (après vérification automatique) ou remise (photo précédente).
 * Salon « 💬 Message apporteur ». Une alerte par photo et par événement (clé `photo:<id>:<événement>`).
 * Le lien « Retirer cette photo » ouvre la fiche de l'apporteur dans la console, où l'acte se pose.
 *
 * 🔴 Prénom + initiale seulement : jamais le nom complet, une coordonnée, un chemin ni l'image.
 */
export function alerterPhotoApporteur(e: {
  photoId: string;
  apporteurId: string;
  prenom: string;
  nom: string;
  evenement: "publiee" | "revenue";
}): Promise<Statut> {
  const qui = prenomEtInitiale(e.prenom, e.nom);
  const lien = `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `apporteurs/${e.apporteurId}`)}`;
  const titre =
    e.evenement === "revenue"
      ? `Photo d'apporteur remise, photo précédente : ${qui}`
      : `Photo d'apporteur mise à jour : ${qui}`;
  return alerter(
    `photo:${e.photoId}:${e.evenement}`,
    `💬 Message apporteur · ${titre}\nPubliée après vérification automatique. Rien à valider.\nRetirer cette photo : ${lien}`,
    "photo-apporteur",
    "messages-apporteurs",
  );
}

/**
 * Une demande venue de la page d'un collaborateur est reprise par Axion-IA.com (`etape: "reprise"`), pour l'un de
 * trois motifs : `echeance` (la fenêtre de suivi INTERNE de 240 minutes ouvrées, `fenetre-rappel.ts`, est écoulée sans
 * rappel : elle n'est jamais promise au client) ; `garde_echue` (l'offre de priorité est caduque à son heure limite,
 * 18 h / 11 h : `heureLimiteGarde`) ; `email_non_remis` (l'e-mail à la personne n'est pas arrivé). Puis elle n'est
 * toujours pas recontactée 2 heures ouvrées après la reprise (`etape: "non_recontacte"`). Le motif `sans_fenetre`
 * (demande sans fenêtre de rappel) ne passe que par la seconde étape ; `garde_echue` est l'alerte du régime garde,
 * sans identité. Salon « Clients ». Une alerte par demande et par étape (clé
 * `demande-page-<étape>-<id>`, 7 jours : le passage du worker ne regarde que les reprises récentes).
 *
 * 🔴 Prénom de la PERSONNE de la page (jamais son nom), nom de l'entreprise et lien console SEULEMENT :
 * aucune coordonnée, aucun message du client.
 */
export function alerterDemandeNonRappelee(e: {
  demandeId: string;
  etape: "reprise" | "non_recontacte";
  /** Motif de la reprise : `email_non_remis` = l'e-mail n'est jamais arrivé, l'offre n'est pas encore caduque. */
  motif?: "echeance" | "email_non_remis" | "garde_echue";
  /** Absents pour `garde_echue` (RGPD C7 : aucune identité dans cette alerte). */
  prenomPersonne?: string;
  entreprise?: string;
  lienConsole: string;
}): Promise<Statut> {
  const prenom = e.prenomPersonne ?? "la personne";
  const entreprise = e.entreprise ?? "l'entreprise";
  const texte =
    e.etape === "reprise" && e.motif === "garde_echue"
      ? `⏰ Heure limite passée sans clic (offre caduque) : une demande est à appeler par Axion-IA.com. ${e.lienConsole}`
      : e.etape === "reprise" && e.motif === "email_non_remis"
        ? `⏰ L'e-mail à ${prenom} n'a pas été remis : la demande de ${entreprise} ne lui est pas parvenue. À Axion-IA.com de reprendre : ${e.lienConsole}`
        : e.etape === "reprise"
          ? `⏰ La fenêtre de suivi interne est écoulée : la demande de ${entreprise} (page de ${prenom}) n'a pas été rappelée. À Axion-IA.com de reprendre : ${e.lienConsole}`
          : `🚨 ${entreprise} (page de ${prenom}) n'est toujours pas recontactée, 2 heures ouvrées après la reprise par Axion-IA.com : ${e.lienConsole}`;
  return alerter(
    `demande-page-${e.etape}-${e.demandeId}`,
    texte,
    `demande-page-${e.etape}`,
    "clients",
  );
}
