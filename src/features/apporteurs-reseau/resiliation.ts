/**
 * Réseau d'apporteurs — FIN DE VIE du contrat : « Résilier » et « Enregistrer une reprise ».
 *
 * Contrat v2, article 12 :
 *   · 12.1 les attributions provisoires (réservées, en attente) sont annulées, les attributions
 *     définitives non converties prennent fin ;
 *   · 12.1 bis (à partir de la 2.11) : si la SOCIÉTÉ résilie avec préavis (11.1), elles se poursuivent
 *     au contraire jusqu'à leur terme (`sortDesAttributions`) ;
 *   · 12.2 les commissions déjà acquises sont facturées et payées comme les autres (plus de
 *     seuil ni de « dernier relevé » : chaque commission due est facturée dès qu'elle l'est) ;
 *   · 12.3 les commandes signées AVANT la fin continuent d'ouvrir droit à commission : le
 *     passage quotidien lit les présentations protégées, y compris terminées, et
 *     `commandeCouverte` compare la date de commande au terme de la protection. On ramène donc
 *     ce terme à la date de résiliation (jamais plus tard) : rien d'antérieur n'est perdu.
 *
 * ⛔ Une commission déjà créée (à qualifier, en attente de vigilance, due) est ACQUISE : elle
 * n'est jamais annulée ni supprimée ici. Le brief parlait de « provisoires » ; le contrat (12.2
 * et 12.3) ne connaît de provisoire que l'attribution, pas la commission.
 *
 * Reprise (art. 4.5 et 12.4) : une ligne `reprise` de montant NÉGATIF, déduite de la prochaine autofacture du même apporteur.
 * Elle est enregistrée à la main (montant + motif) : savoir si la restitution donne lieu à reprise
 * (client qui réclame, ou restitution décidée par la Société) est un jugement, pas un calcul.
 *
 * ⚠️ Module sans `server-only` : testable directement, appelé seulement par la console.
 */

import { randomUUID } from "node:crypto";

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { estEnPreavis, precisionDernierJour } from "./preavis-textes";

import { jobIdDejaGare } from "@/server/email/outbox-service";

import { alerteInterne } from "./alerte-interne";
import { jourParis } from "./autofacture-donnees";
import { lireAvenantEnregistre } from "./avenant/depot";
import { dejaEnvoye } from "./commissions";
import { envoyer } from "./envois";
import { ajouterMois, euros, finDeProtection, versionContratSignee } from "./regles";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import {
  avenantEnVigueur,
  basculeVersRendezVous,
  dateEffetAvenant,
  regleDe,
  sansAvenantGarantie,
  VERSION_REGLE_RESERVATION,
  versionAuMoins,
} from "./regle-attribution";
import { retirerPageEquipeDeLApporteur } from "./page-equipe-retrait";
import { revaliderCheminsDepuisLeWorker } from "@/lib/equipe/revalider-distant";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { lireReservations, tableAbsente } from "./reservation-presentation";
import { argentEnJeu } from "./retrait";
import { signalerErreurReseau } from "./signaler";

// ── Résiliation ──────────────────────────────────────────────────────────

export interface PresentationARegler {
  id: string;
  statut: string;
  protegeeJusquAt: Date | null;
  /** Règle par rendez-vous : la fin de la réservation provisoire, si la présentation en porte une. */
  reserveeJusquAt?: Date | null;
}

/** Ce qu'il faut écrire sur chaque présentation en cours. Pur. */
export function planResiliation(
  presentations: readonly PresentationARegler[],
  maintenant: Date,
): Array<{ id: string; protegeeJusquAt: Date | null; reserveeJusquAt: Date | null }> {
  return presentations
    .filter((p) => p.statut === "reservee" || p.statut === "confirmee")
    .map((p) => ({
      id: p.id,
      // Le terme ne recule que s'il était plus tard : une commande antérieure reste couverte.
      protegeeJusquAt:
        p.protegeeJusquAt && p.protegeeJusquAt.getTime() > maintenant.getTime()
          ? maintenant
          : p.protegeeJusquAt,
      // Même règle pour la réservation (art. 12.3) : une commande signée avant la résiliation reste
      // couverte, aucune commande d'après ne l'est, et la réservation ne se prolonge pas.
      reserveeJusquAt:
        p.reserveeJusquAt && p.reserveeJusquAt.getTime() > maintenant.getTime()
          ? maintenant
          : (p.reserveeJusquAt ?? null),
    }));
}

/** `indetermine` : une donnée manque pour trancher ; la résiliation ne s'exécute pas (jamais de coupure au doute). */
export type SortDesAttributions = "maintenues" | "terminees" | "indetermine";

/**
 * Que deviennent les réservations et attributions en cours à la fin du contrat ? Pur.
 * « maintenues » jusqu'à leur terme si la Société résilie avec préavis (11.1) un contrat EN VIGUEUR en 2.11 ou
 * plus, par signature ou par avenant enregistré (12.1 bis) ; « terminees » dans tous les autres cas (12.1).
 */
export function sortDesAttributions(e: {
  resiliation: { initiative: string; fondement: string } | null;
  signature: unknown;
  /** Les avenants ENREGISTRÉS de l'apporteur. */
  avenants: unknown;
  effetLe: Date;
  /** Avenant n° 2 notifié avant la résiliation, quelle que soit la réponse (`engagementNotifie`). */
  engagement?: boolean;
}): SortDesAttributions {
  const { initiative, fondement } = e.resiliation ?? { initiative: "", fondement: "" };
  if (fondement === "11.2" || fondement === "12.5") return "terminees";
  if (fondement === "11.1" && initiative === "apporteur") return "terminees";
  if (e.engagement && fondement === "11.1" && initiative === "societe") return "maintenues";
  // Le contrat en vigueur à son dernier instant : un avenant qui prend effet le jour de la fin n'en est pas.
  const enVigueur = avenantEnVigueur(e.avenants, new Date(e.effetLe.getTime() - 1));
  if (versionContratSignee(e.signature) === null) return "indetermine";
  if (!versionAuMoins(e.signature, VERSION_REGLE_RESERVATION, enVigueur)) return "terminees";
  return fondement === "11.1" && initiative === "societe" ? "maintenues" : "indetermine";
}

/**
 * L'avenant n° 2 (2.11) porte un engagement de la Société, valable quelle que soit la réponse (son article 7), pour
 * toute résiliation notifiée ensuite. Le jour même compte : au doute, en faveur de l'apporteur.
 */
export function engagementNotifie(
  propositions: ReadonlyArray<{ versionCible: string; proposeAt: Date }>,
  notifieeLe: Date,
): boolean {
  return propositions.some(
    (p) =>
      p.versionCible === VERSION_REGLE_RESERVATION &&
      jourParis(p.proposeAt) <= jourParis(notifieeLe),
  );
}

/** Tous les avenants n° 2 proposés à cet apporteur, refusés et retirés compris. Table absente : aucun. */
async function lireEngagement(apporteurId: string, notifieeLe: Date): Promise<boolean> {
  try {
    const ls = await prisma.apporteurAvenant.findMany({
      where: { apporteurId, versionCible: VERSION_REGLE_RESERVATION },
      select: { versionCible: true, proposeAt: true },
    });
    return engagementNotifie(ls, notifieeLe);
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}

/** `sortDesAttributions` sur le dossier en base. Table des résiliations absente : qui résilie est inconnu. */
async function lireSortDesAttributions(
  apporteurId: string,
  signature: unknown,
  effetLe: Date,
  avecEngagement = true,
): Promise<SortDesAttributions> {
  let resiliation: { initiative: string; fondement: string; notifieeLe: Date } | null = null;
  try {
    resiliation = await prisma.apporteurResiliation.findUnique({
      where: { apporteurId },
      select: { initiative: true, fondement: true, notifieeLe: true },
    });
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  return sortDesAttributions({
    resiliation,
    signature,
    avenants: await lireAvenantEnregistre(apporteurId),
    effetLe,
    engagement:
      avecEngagement && resiliation
        ? await lireEngagement(apporteurId, resiliation.notifieeLe)
        : false,
  });
}

/**
 * Le contrat de cet apporteur est-il résilié AVEC maintien de ses réservations et attributions ? Pour les gardes
 * qui refusent un apporteur « resilie ». Au moindre doute : faux (le refus d'avant). À appeler HORS transaction
 * (une table absente annulerait une transaction Postgres).
 */
export async function lireAttributionsMaintenues(apporteurId: string): Promise<boolean> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, resilieAt: true, signatureApporteur: true },
  });
  if (a?.statut !== "resilie" || !a.resilieAt) return false;
  return (
    (await lireSortDesAttributions(apporteurId, a.signatureApporteur, a.resilieAt)) === "maintenues"
  );
}

/**
 * Ce que les deux e-mails de fin de contrat disent du maintien : rien s'il n'y en a pas ; sinon, s'il vient du
 * CONTRAT (la phrase cite l'article 12.1 bis) ou du seul engagement de la Société (elle ne le cite pas).
 * Champs facultatifs : un ancien worker les ignore.
 */
async function champsMaintien(
  apporteurId: string,
  signature: unknown,
  effetLe: Date,
): Promise<{ reservationsMaintenues?: true; maintienParEngagement?: true }> {
  if ((await lireSortDesAttributions(apporteurId, signature, effetLe)) !== "maintenues") return {};
  const parContrat =
    (await lireSortDesAttributions(apporteurId, signature, effetLe, false)) === "maintenues";
  return { reservationsMaintenues: true, ...(parContrat ? {} : { maintienParEngagement: true }) };
}

const STATUTS_RESILIABLES = ["signe"] as const;

// ── Résiliation en deux temps (lot L1b, 2026-11-25) ──────────────────────
// 1. NOTIFIER (`notifierResiliation`) : ligne `apporteur_resiliation`, journal, e-mail. Le statut
//    reste « signe » : l'apporteur peut continuer à présenter des entreprises pendant le préavis.
// 2. PRENDRE EFFET (`executerResiliation`) : à la date d'effet, par le passage quotidien (ou
//    aussitôt pour 11.2 et 12.5). Seule cette fonction écrit le statut « resilie ».
// Les seules échéances portent sur ce que FAIT AXION (préavis) : aucune sur l'apporteur.

// ⚖️ DÉCOMPTE (décision du dirigeant, 25/11/2026, arts. 641-642 du code de procédure civile) :
// le jour de la notification (ou de la mise en demeure) NE COMPTE PAS. Préavis de 30 jours notifié
// le 1er décembre : le contrat prend fin le 31 décembre au soir, la résiliation prend effet le
// 1er janvier à 00 h (Paris). Mise en demeure de 15 jours le 1er : résiliation possible le 17.
/** Délai de la mise en demeure restée sans effet (article 11.2), en jours de Paris, jour de la mise en demeure exclu. */
export const MISE_EN_DEMEURE_JOURS = 15;
/** Ancienneté maximale de la date de notification saisie (jamais d'effet rétroactif). */
export const NOTIFICATION_MAX_ANTERIORITE_JOURS = 7;

/** Préavis de l'article 11.1, en jours de Paris, jour de la notification exclu. */
export const DELAI_RESILIATION_11_1_JOURS = 30;

export type InitiativeResiliation = "societe" | "apporteur";
export type FondementResiliation = "11.1" | "11.2" | "12.5";

/** Minuit, heure de Paris, au début du jour « AAAA-MM-JJ ». */
function minuitParis(jour: string): Date {
  const [a, m, j] = jour.split("-").map(Number);
  for (const h of [23, 22]) {
    const c = new Date(Date.UTC(a!, m! - 1, j! - 1, h));
    if (jourParis(c) === jour && jourParis(new Date(c.getTime() - 1)) !== jour) return c;
  }
  return new Date(Date.UTC(a!, m! - 1, j!, 0));
}

/** Le premier jour où la résiliation peut intervenir : le délai de `n` jours est ÉCOULÉ, le jour de départ n'étant pas compté. */
function lendemainDuDelai(jour: string, n: number): string {
  return plusJours(jour, n + 1);
}

function plusJours(jour: string, n: number): string {
  const [a, m, j] = jour.split("-").map(Number);
  return new Date(Date.UTC(a!, m! - 1, j! + n)).toISOString().slice(0, 10);
}

export type PlanNotification =
  { ok: true; effetLe: Date; immediat: boolean } | { ok: false; message: string };

/**
 * La date d'effet d'une résiliation, ou un refus. Pur.
 *   · 11.1 : notification + 30 jours de Paris, jour de la notification exclu (effet le 1er janvier pour une notification du 1er décembre) ; jamais plus tôt (une date d'effet plus proche est
 *     refusée) ; plus tard seulement à la demande écrite de l'apporteur ;
 *   · 11.2 : mise en demeure antérieure et motif obligatoires ; effet immédiat ;
 *   · 12.5 : motif obligatoire ; effet immédiat.
 */
export function planNotificationResiliation(e: {
  initiative: InitiativeResiliation;
  fondement: FondementResiliation;
  notifieeLe: Date;
  miseEnDemeureLe?: Date | null;
  motif?: string | null;
  /** 11.1 : date d'effet demandée par écrit. Jamais antérieure au préavis. */
  effetDemandeLe?: Date | null;
  maintenant: Date;
}): PlanNotification {
  const motif = (e.motif ?? "").trim();
  if (Number.isNaN(e.notifieeLe.getTime()))
    return { ok: false, message: "Indiquez la date de la notification écrite." };
  if (jourParis(e.notifieeLe) > jourParis(e.maintenant))
    return { ok: false, message: "La date de notification ne peut pas être dans le futur." };
  // Pas d'effet rétroactif : la notification saisie ne remonte pas à plus de 7 jours.
  if (
    jourParis(e.notifieeLe) <
    plusJours(jourParis(e.maintenant), -NOTIFICATION_MAX_ANTERIORITE_JOURS)
  )
    return {
      ok: false,
      message: `La date de notification ne peut pas remonter à plus de ${NOTIFICATION_MAX_ANTERIORITE_JOURS} jours.`,
    };
  if (e.fondement === "11.1") {
    if (motif)
      return {
        ok: false,
        message: "L'article 11.1 dispense de motiver : ne saisissez pas de motif.",
      };
    const minimum = minuitParis(
      lendemainDuDelai(jourParis(e.notifieeLe), DELAI_RESILIATION_11_1_JOURS),
    );
    if (e.effetDemandeLe) {
      if (!(e.effetDemandeLe.getTime() >= minimum.getTime()))
        return { ok: false, message: "Le préavis de 30 jours ne peut pas être raccourci." };
      if (e.initiative !== "apporteur")
        return { ok: false, message: "Seul l'apporteur peut demander un effet plus lointain." };
      return { ok: true, effetLe: minuitParis(jourParis(e.effetDemandeLe)), immediat: false };
    }
    return { ok: true, effetLe: minimum, immediat: false };
  }
  if (e.initiative !== "societe")
    return { ok: false, message: "Ce fondement ne relève que d'Axion-IA.com." };
  if (!motif) return { ok: false, message: "Indiquez le motif." };
  if (e.fondement === "11.2") {
    const m = e.miseEnDemeureLe;
    if (
      !m ||
      Number.isNaN(m.getTime()) ||
      !(lendemainDuDelai(jourParis(m), MISE_EN_DEMEURE_JOURS) <= jourParis(e.notifieeLe))
    )
      return {
        ok: false,
        message: `L'article 11.2 exige une mise en demeure restée sans effet pendant ${MISE_EN_DEMEURE_JOURS} jours.`,
      };
  }
  return { ok: true, effetLe: e.maintenant, immediat: true };
}

/** « 1er février 2027 » : lu par la fiche et par les e-mails de résiliation. */
export const jourLong = (d: Date) =>
  d
    .toLocaleDateString("fr-FR", {
      timeZone: "Europe/Paris",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .replace(/^1 /, "1er ");

/** Le dernier jour du contrat : la veille de la prise d'effet (effet le 1er janvier → fin le 31 décembre au soir). */
export function dernierJourDuContrat(effetLe: Date): Date {
  return new Date(`${plusJours(jourParis(effetLe), -1)}T12:00:00Z`);
}

/** Le dernier jour réel : l'effet lui-même s'il est déjà atteint hors 11.1, sinon la veille de l'effet. */
function dernierJourReel(fondement: string, effetLe: Date): Date {
  return fondement !== "11.1" && effetLe.getTime() <= Date.now()
    ? effetLe
    : dernierJourDuContrat(effetLe);
}

function jourCourt(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** La résiliation notifiée et pas encore effective, dates formatées ; `null` si aucune ou table absente. */
export async function lireResiliationEnCours(apporteurId: string): Promise<{
  notifieeLe: string;
  effetLe: string;
  dernierJourLe: string;
  /** IMP-24 : dernier jour du contrat en JJ/MM/AAAA (le bandeau « Fin du contrat : le … »). */
  dernierJourCourt: string;
  /** IMP-24 : vrai pour un préavis de 30 jours (11.1) ; les fondements 11.2 et 12.5 n'ont pas de préavis. */
  preavis: boolean;
  /** `false` : l'e-mail de notification n'est pas parti (la fiche le dit et propose le renvoi). */
  emailNotifEnvoye: boolean;
  /** `true` : l'e-mail attend une relecture dans la corbeille (pas une panne, rien à renvoyer). */
  emailNotifEnAttente: boolean;
} | null> {
  try {
    const r = await prisma.apporteurResiliation.findUnique({
      where: { apporteurId },
      select: {
        notifieeLe: true,
        effetLe: true,
        executeeAt: true,
        fondement: true,
        emailNotifEnvoyeAt: true,
      },
    });
    const enAttente =
      r && !r.executeeAt && r.emailNotifEnvoyeAt == null
        ? (await jobIdDejaGare(`resiliation-notif-${apporteurId}`)) === true
        : false;
    const dernier = r && !r.executeeAt ? dernierJourReel(r.fondement, r.effetLe) : null;
    return r && !r.executeeAt && dernier
      ? {
          notifieeLe: jourLong(r.notifieeLe),
          effetLe: jourLong(r.effetLe),
          emailNotifEnvoye: r.emailNotifEnvoyeAt != null,
          emailNotifEnAttente: enAttente,
          dernierJourCourt: jourCourt(dernier),
          preavis: estEnPreavis(r),
          // Effet déjà atteint (11.2 / 12.5 dont la prise d'effet a échoué) : le contrat a pris fin ce jour-là.
          dernierJourLe: jourLong(dernier),
        }
      : null;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

/**
 * Une entreprise SANS ligne de réservation est-elle encore sous l'ancienne règle, celle du silence (art. 3.2 des
 * contrats d'avant la 2.8) ? Non si le contrat signé, ou un avenant en vigueur le jour de la déclaration, porte la
 * règle du rendez-vous ; non plus si un avenant l'y fait passer (art. 13.5) avant la date du silence, même quand le
 * passage n'a pas encore écrit la ligne (même décision que son étape de bascule). Pur, interrupteur mis à part.
 */
function silenceVautConfirmation(e: {
  signature: unknown;
  avenants: unknown;
  recueAt: Date;
  silence: Date;
}): boolean {
  if (regleDe(e.signature, true, e.avenants, e.recueAt) !== null) return false;
  const avenant = sansAvenantGarantie(e.avenants);
  const reference = dateEffetAvenant(avenant);
  if (!reference) return true;
  return !basculeVersRendezVous({
    statut: "reservee",
    recueAt: e.recueAt,
    apporteur: { statut: "signe", signature: e.signature, avenant },
    silenceAtteint: e.silence.getTime() <= reference.getTime(),
    aUneLigne: false,
    // Un contact en erreur est écarté par l'appelant.
    rebond: false,
    actif: validationParRendezVousActive(),
    maintenant: reference,
  }).bascule;
}

/**
 * Entreprises que le silence a déjà confirmées à la date d'effet, mais que rien n'a encore écrites : retenues par un
 * rendez-vous encore à trancher, ou sous l'ancienne règle (contrats d'avant la 2.8, art. 3.2) avec un silence tombé
 * depuis le dernier passage, qui termine les contrats AVANT de confirmer. À la fin du contrat, plus rien ne pourra les
 * valider. Elles gardent ce que le silence leur donnait, coupé à la date d'effet : une commande signée avant la fin
 * reste couverte (art. 12.3). `aSignaler` : seulement celles dont le rendez-vous à trancher donnait davantage (silence
 * pas encore atteint, contact en erreur, terme plus court) ; l'équipe est prévenue, rien n'est décidé à sa place.
 */
async function lireAttenteAlaFin(
  apporteurId: string,
  signature: unknown,
  effetLe: Date,
  /** Présentations qui portent une ligne de réservation : le silence ne les confirme jamais. */
  avecLigne: ReadonlyMap<string, unknown>,
) {
  const { dateDuSilence, lireRendezVousADecider } = await import("./validation-rendez-vous");
  const { idsPriseDeContactRebondie } = await import("./rebonds");
  const sortie = new Map<
    string,
    { confirmeeAt: Date; confirmationTacite: true; protegeeJusquAt: Date }
  >();
  const aSignaler: string[] = [];
  const lignes = await prisma.presentationEntreprise.findMany({
    where: { apporteurId, statut: "reservee", recueAt: { lt: effetLe } },
    select: { id: true, recueAt: true, contactEnvoyeAt: true },
  });
  const ids = lignes.map((p) => p.id);
  const aDecider = await lireRendezVousADecider(ids);
  const sansLigne = lignes.filter((p) => !aDecider.has(p.id) && !avecLigne.has(p.id));
  const avenants = sansLigne.length > 0 ? await lireAvenantEnregistre(apporteurId) : null;
  const parSilence = new Set(
    sansLigne
      .filter((p) => {
        const silence = dateDuSilence(p);
        return (
          silence.getTime() <= effetLe.getTime() &&
          silenceVautConfirmation({ signature, avenants, recueAt: p.recueAt, silence })
        );
      })
      .map((p) => p.id),
  );
  if (aDecider.size === 0 && parSilence.size === 0) return { gardees: sortie, aSignaler };
  const rebonds = await idsPriseDeContactRebondie(ids);
  for (const p of lignes) {
    if (!aDecider.has(p.id) && !parSilence.has(p.id)) continue;
    const silence = dateDuSilence(p);
    const fin = finDeProtection(p.recueAt);
    const acquise = !rebonds.has(p.id) && silence.getTime() <= effetLe.getTime();
    if (aDecider.has(p.id) && (!acquise || fin.getTime() < effetLe.getTime())) aSignaler.push(p.id);
    if (!acquise) continue;
    sortie.set(p.id, {
      confirmeeAt: silence,
      confirmationTacite: true,
      protegeeJusquAt: fin.getTime() > effetLe.getTime() ? effetLe : fin,
    });
  }
  return { gardees: sortie, aSignaler };
}

/** Écriture conditionnelle : deux passages ne résilient pas deux fois. */
export async function executerResiliation(
  apporteurId: string,
  effetLe: Date,
  maintenant: Date = new Date(),
): Promise<{ ok: true; message: string } | { ok: false; message: string; donneeManquante?: true }> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      id: true,
      statut: true,
      prenom: true,
      email: true,
      versionLien: true,
      signatureApporteur: true,
    },
  });
  if (!a) return { ok: false, message: "Apporteur introuvable." };
  if (!(STATUTS_RESILIABLES as readonly string[]).includes(a.statut))
    return { ok: false, message: "Seul un contrat signé peut être résilié." };
  const sort = await lireSortDesAttributions(apporteurId, a.signatureApporteur, effetLe);
  if (sort === "indetermine")
    return {
      ok: false,
      donneeManquante: true,
      message:
        "Résiliation non exécutée : impossible de savoir qui résilie, ou quelle version du contrat est en vigueur. Rien n'a été modifié : le contrat reste ouvert, déclarations comprises. Signalez-le à l'équipe technique ; la prise d'effet sera reprise au passage suivant.",
    };
  const maintenues = sort === "maintenues";
  // Décision écrite du dirigeant (27/11) : à la PRISE D'EFFET, le lien de l'espace est COUPÉ,
  // par le mécanisme commun de révocation (`versionLien` incrémentée dans la même écriture
  // conditionnelle : l'ancien jeton cesse aussitôt de valider). Jamais à la notification :
  // pendant le préavis, l'apporteur présente encore des entreprises depuis son espace.
  // (PR 2508 l'avait laissé vivant, avec un mode « archive » en lecture : retiré aussi.)

  // Lues AVANT la transaction (tolérant à la table absente : une erreur dans une transaction Postgres
  // l'aurait annulée). Aucune ligne : rien à ramener.
  const reservations = await lireReservations(
    (
      await prisma.presentationEntreprise.findMany({
        where: { apporteurId, statut: "reservee" },
        select: { id: true },
      })
    ).map((p) => p.id),
  );
  const attente = await lireAttenteAlaFin(apporteurId, a.signatureApporteur, effetLe, reservations);
  const termine = await prisma.$transaction(
    async (tx) => {
      const r = await tx.apporteurReseau.updateMany({
        where: { id: apporteurId, statut: "signe" },
        data: {
          statut: "resilie",
          resilieAt: effetLe,
          versionLien: { increment: 1 },
        },
      });
      if (r.count !== 1) return null;
      const presentations = await tx.presentationEntreprise.findMany({
        where: { apporteurId, statut: { in: ["reservee", "confirmee"] } },
        select: { id: true, statut: true, protegeeJusquAt: true, recueAt: true },
      });
      // Maintenues (12.1 bis) : ni le statut ni aucun terme ne change. Seulement celles EN COURS à la fin du contrat :
      // une déclaration reçue ensuite (avant ce passage) se termine, comme dans les autres cas.
      const plan = planResiliation(
        presentations
          .filter((p) => !maintenues || p.recueAt.getTime() >= effetLe.getTime())
          .map((p) => ({
            ...p,
            reserveeJusquAt: reservations.get(p.id)?.reserveeJusquAt ?? null,
          })),
        effetLe,
      );
      const enAttente = new Set(
        presentations.filter((p) => p.statut === "reservee").map((p) => p.id),
      );
      for (const p of plan) {
        if (reservations.has(p.id) && p.reserveeJusquAt) {
          // Conditionnelle : ne touche qu'une réservation qui courait encore.
          await tx.presentationReservation.updateMany({
            where: { presentationId: p.id, reserveeJusquAt: { gt: p.reserveeJusquAt } },
            data: { reserveeJusquAt: p.reserveeJusquAt },
          });
        }
        let terme = p.protegeeJusquAt;
        if (enAttente.has(p.id)) {
          const r = await tx.presentationEntreprise.updateMany({
            where: { id: p.id, statut: "reservee" },
            data: { statut: "terminee", protegeeJusquAt: terme, ...attente.gardees.get(p.id) },
          });
          if (r.count === 1) continue;
          // Validée au même instant : relue, elle garde sa date et son origine ; seul son terme est coupé.
          const relue = await tx.presentationEntreprise.findUnique({
            where: { id: p.id },
            select: { statut: true, protegeeJusquAt: true },
          });
          if (relue?.statut !== "confirmee") continue;
          terme =
            relue.protegeeJusquAt && relue.protegeeJusquAt.getTime() > effetLe.getTime()
              ? effetLe
              : relue.protegeeJusquAt;
        }
        await tx.presentationEntreprise.update({
          where: { id: p.id },
          data: { statut: "terminee", protegeeJusquAt: terme },
        });
      }
      await tx.apporteurResiliation.updateMany({
        where: { apporteurId, executeeAt: null },
        data: { executeeAt: maintenant },
      });
      await tx.activityLog.create({
        data: {
          action: "apporteur.resiliation_effective",
          targetType: "apporteur_reseau",
          targetId: apporteurId,
          changes: {
            effetLe: effetLe.toISOString(),
            attributionsTerminees: plan.length,
            ...(maintenues ? { attributionsMaintenues: presentations.length - plan.length } : {}),
          } as object,
        },
      });
      return maintenues ? presentations.length - plan.length : plan.length;
    },
    { timeout: 15_000 },
  );
  if (termine === null) return { ok: false, message: "Ce contrat vient déjà d'être résilié." };

  // Maintenues : le rendez-vous se décide encore, le passage quotidien le rappelle.
  for (const id of maintenues ? [] : attente.aSignaler)
    await alerteInterne({
      jobId: `apporteur-rdv-fin-contrat-${id}`,
      code: "apporteur_rdv_fin_contrat",
      titre: "Contrat terminé avec un rendez-vous réservé sans décision",
      message:
        "Le contrat d'un apporteur a pris fin alors qu'un rendez-vous réservé attendait votre décision. Une commande signée entre cette réservation et la fin du contrat peut lui revenir. Signalez-le à l'équipe technique pour vérifier.",
      cibleType: "PresentationEntreprise",
      cibleId: id,
      maintenant,
    });

  // Lot 39, PR 5 : la page « Équipe » de l'apporteur est retirée À LA PRISE D'EFFET (jamais pendant le préavis :
  // il travaille encore). Bloc séparé : aucune erreur ici ne défait la résiliation, et l'étape de rattrapage du
  // passage quotidien reprend ce qui aurait échoué.
  await retirerPageEquipeDeLApporteur(apporteurId, "fin_contrat", {
    dateEffet: effetLe,
    maintenant,
  }).catch(() => undefined);

  // Bascule directe : la fiche et la liste sont revalidées tout de suite, sans attendre l'ISR. Jamais bloquant.
  await revaliderFicheApresResiliation(apporteurId);

  // E-mail de prise d'effet : après la transaction, jamais bloquant pour elle.
  await envoyerEmailPriseEffet(apporteurId, effetLe, maintenant);
  return {
    ok: true,
    message: `Contrat résilié : ${termine} ${maintenues ? "réservation(s) ou attribution(s) maintenue(s) jusqu'à leur terme" : "attribution(s) terminée(s)"}, lien de l'espace révoqué, rappels coupés. Les commissions acquises restent à verser : elles sont facturées comme les autres.`,
  };
}

/**
 * Vrai si la page du collaborateur a été en ligne puis retirée PAR la fin du contrat
 * (`withdrawnBy = "fin_contrat"`, cf. `page-equipe-retrait.ts`). Ne lève jamais : en cas de doute, faux.
 */
async function pageRetireeAvecLeContrat(apporteurId: string): Promise<boolean> {
  try {
    const f = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { publishedAt: true, status: true, withdrawnBy: true },
    });
    return !!f && f.publishedAt != null && f.status === "retire" && f.withdrawnBy === "fin_contrat";
  } catch (err) {
    signalerErreurReseau("résiliation : état de la page", err);
    return false;
  }
}

/**
 * E-mail de prise d'effet. Idempotent : même clé de journal (`resiliation-effet-<id>`), et
 * `emailEffetEnvoyeAt` n'est posé que si l'envoi est parti. Appelé à la prise d'effet, puis chaque
 * jour par `renvoyerEmailsEffetManques` pour celui qui n'est pas parti. Ne lève jamais.
 */
export async function envoyerEmailPriseEffet(
  apporteurId: string,
  effetLe: Date,
  maintenant: Date,
): Promise<"envoye" | "non-envoye"> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { prenom: true, email: true, signatureApporteur: true },
    });
    if (!a) return "non-envoye";
    const argent = await argentEnJeu(apporteurId);
    const pageRetiree = await pageRetireeAvecLeContrat(apporteurId);
    const maintien = (await lireAttributionsMaintenues(apporteurId))
      ? await champsMaintien(apporteurId, a.signatureApporteur, effetLe)
      : {};
    const destinataire = decryptPii(a.email) ?? "";
    // Le lien est révoqué à la prise d'effet : aucun lien dans la charge, même avec de l'argent
    // en jeu (le versement ne dépend pas du lien ; le gabarit annonce la fin de l'accès).
    if (!destinataire) return "non-envoye";
    const r = await envoyer({
      gabarit: "apporteur-resiliation-effective",
      destinataire,
      payload: {
        prenom: decryptPii(a.prenom) ?? "",
        effetLe: jourLong(effetLe),
        argentEnJeu: argent,
        // Champ facultatif : un ancien worker l'ignore.
        ...(pageRetiree ? { pageRetiree: true } : {}),
        ...maintien,
      },
      entityType: "ApporteurReseau",
      entityId: apporteurId,
      jobId: `resiliation-effet-${apporteurId}`,
    });
    if (r === "envoye") {
      await poserHorodatage(apporteurId, { emailEffetEnvoyeAt: maintenant });
      return "envoye";
    }
  } catch (err) {
    signalerErreurReseau("résiliation : e-mail de prise d'effet", err);
  }
  return "non-envoye";
}

/** Fenêtre de reprise : au-delà, l'e-mail n'a plus de sens et reste à la main. */
export const REPRISE_EMAIL_EFFET_JOURS = 30;

/**
 * Passage quotidien : renvoie l'e-mail de prise d'effet d'une résiliation déjà exécutée dont
 * l'envoi n'est pas parti (`emailEffetEnvoyeAt` vide). Se tait s'il n'y a rien. Rend le nombre
 * d'e-mails partis. Table absente : rien.
 */
export async function renvoyerEmailsEffetManques(maintenant: Date): Promise<number> {
  let lignes: Array<{ apporteurId: string; effetLe: Date }> = [];
  try {
    lignes = await prisma.apporteurResiliation.findMany({
      where: {
        executeeAt: {
          not: null,
          gte: new Date(maintenant.getTime() - REPRISE_EMAIL_EFFET_JOURS * 86_400_000),
        },
        emailEffetEnvoyeAt: null,
      },
      select: { apporteurId: true, effetLe: true },
      take: 100,
    });
  } catch (err) {
    if (tableAbsente(err)) return 0;
    throw err;
  }
  let partis = 0;
  for (const l of lignes) {
    if ((await envoyerEmailPriseEffet(l.apporteurId, l.effetLe, maintenant)) === "envoye")
      partis += 1;
  }
  return partis;
}

async function poserHorodatage(
  apporteurId: string,
  data: { emailNotifEnvoyeAt?: Date; emailEffetEnvoyeAt?: Date },
): Promise<void> {
  try {
    await prisma.apporteurResiliation.updateMany({ where: { apporteurId }, data });
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
}

/**
 * Les résiliations notifiées dont la date d'effet est atteinte prennent effet. Table absente
 * (le worker peut tourner avant la migration) : rien à faire. Une seule exécution par apporteur
 * (écriture conditionnelle dans `executerResiliation`).
 */
export async function executerResiliationsEchues(maintenant: Date): Promise<void> {
  let echues: Array<{ apporteurId: string; effetLe: Date }> = [];
  try {
    echues = await prisma.apporteurResiliation.findMany({
      where: { effetLe: { lte: maintenant }, executeeAt: null },
      select: { apporteurId: true, effetLe: true },
    });
  } catch (err) {
    if (tableAbsente(err)) return;
    throw err;
  }
  for (const r of echues) {
    try {
      const res = await executerResiliation(r.apporteurId, r.effetLe, maintenant);
      if (!res.ok && res.donneeManquante) {
        // La ligne reste ouverte : reprise à chaque passage tant que le dossier n'est pas complété.
        await alerteInterne({
          // Un rappel par mois : `alerteInterne` n'envoie qu'une fois par clé.
          jobId: `apporteur-resiliation-a-verifier-${r.apporteurId}-${jourParis(maintenant).slice(0, 7)}`,
          code: "apporteur_resiliation_a_verifier",
          titre: "Résiliation à vérifier : elle n'a pas pris effet",
          message: res.message,
          cibleType: "ApporteurReseau",
          cibleId: r.apporteurId,
          niveau: "critique",
          chemin: `apporteurs/${r.apporteurId}`,
          maintenant,
        });
        signalerErreurReseau("résiliation échue : donnée manquante", new Error("donnée manquante"));
      } else if (!res.ok) {
        // Introuvable, plus « signe » ou déjà résilié : définitif. On clôt la ligne (sinon elle
        // reviendrait chaque jour) et on le signale.
        await prisma.apporteurResiliation.updateMany({
          where: { apporteurId: r.apporteurId, executeeAt: null },
          data: { executeeAt: maintenant },
        });
        signalerErreurReseau(
          "résiliation échue non exécutée",
          new Error("résiliation échue non exécutée"),
        );
      }
    } catch (err) {
      signalerErreurReseau("résiliation échue en échec", err);
    }
  }
}

/** Ce qu'il faut pour (re)construire l'e-mail de notification d'une résiliation. */
interface DonneesNotification {
  apporteurId: string;
  initiative: string;
  fondement: string;
  notifieeLe: Date;
  effetLe: Date;
  miseEnDemeureLe: Date | null;
  motif: string | null;
}

/**
 * E-mail de notification de la résiliation. Idempotent : même clé de journal à chaque appel
 * (`resiliation-notif-<id>`), donc un renvoi ne double jamais l'e-mail ; `emailNotifEnvoyeAt`
 * n'est posé que si l'envoi est parti. Ne lève jamais. Sert à la notification, au renvoi
 * quotidien et au bouton de renvoi manuel : une seule construction du message.
 */
async function envoyerEmailNotification(
  r: DonneesNotification,
  maintenant: Date,
): Promise<{ parti: boolean; enAttente?: boolean; resultat: string }> {
  try {
    const jobId = `resiliation-notif-${r.apporteurId}`;
    // Déjà parti au journal mais horodatage raté (ou tâche purgée) : on pose l'horodatage, on ne
    // renvoie JAMAIS (l'apporteur recevrait la notification deux fois).
    if (await dejaEnvoye(jobId)) {
      await poserHorodatage(r.apporteurId, { emailNotifEnvoyeAt: maintenant });
      return { parti: true, resultat: "deja-parti" };
    }
    // Déjà garé dans la corbeille « à valider » : pris en charge par un humain, pas une panne.
    // `EmailOutbox.jobId` n'est pas unique : renvoyer ajouterait une ligne à chaque passage.
    if ((await jobIdDejaGare(jobId)) === true)
      return { parti: false, enAttente: true, resultat: "en-validation" };
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: r.apporteurId },
      select: { prenom: true, email: true, signatureApporteur: true },
    });
    const destinataire = a ? (decryptPii(a.email) ?? "") : "";
    if (!a || !destinataire) return { parti: false, resultat: "adresse absente" };
    const fondement =
      r.fondement === "11.1"
        ? r.initiative === "apporteur"
          ? "11.1-apporteur"
          : "11.1-societe"
        : r.fondement;
    const maintien = await champsMaintien(r.apporteurId, a.signatureApporteur, r.effetLe);
    const res = await envoyer({
      gabarit: "apporteur-resiliation-notifiee",
      destinataire,
      payload: {
        prenom: decryptPii(a.prenom) ?? "",
        fondement,
        notifieeLe: jourLong(r.notifieeLe),
        effetLe: jourLong(r.effetLe),
        ...(r.fondement === "11.2" && r.miseEnDemeureLe
          ? { miseEnDemeureLe: jourLong(r.miseEnDemeureLe) }
          : {}),
        ...(r.motif && r.fondement !== "11.1" ? { motif: r.motif } : {}),
        ...maintien,
      },
      entityType: "ApporteurReseau",
      entityId: r.apporteurId,
      jobId,
    });
    if (res === "envoye") {
      await poserHorodatage(r.apporteurId, { emailNotifEnvoyeAt: maintenant });
      return { parti: true, resultat: res };
    }
    return { parti: false, enAttente: res === "en-validation", resultat: res };
  } catch (err) {
    signalerErreurReseau("résiliation : e-mail de notification", err);
    return { parti: false, resultat: "indisponible" };
  }
}

const SELECTION_NOTIFICATION = {
  apporteurId: true,
  initiative: true,
  fondement: true,
  notifieeLe: true,
  effetLe: true,
  miseEnDemeureLe: true,
  motif: true,
} as const;

/**
 * Passage quotidien : renvoie l'e-mail de NOTIFICATION d'une résiliation dont l'envoi n'est pas
 * parti (`emailNotifEnvoyeAt` vide), tant que la résiliation date de moins de 30 jours. Même clé de
 * journal que l'envoi d'origine : jamais de doublon. Rend le nombre d'e-mails partis.
 */
export async function renvoyerEmailsNotificationManques(maintenant: Date): Promise<number> {
  let lignes: DonneesNotification[] = [];
  try {
    lignes = await prisma.apporteurResiliation.findMany({
      where: {
        emailNotifEnvoyeAt: null,
        // Une fois l'e-mail d'effet parti, l'apporteur est prévenu par écrit : la notification
        // ne repart plus (elle arriverait APRÈS « résiliation effective »).
        emailEffetEnvoyeAt: null,
        creeAt: { gte: new Date(maintenant.getTime() - REPRISE_EMAIL_EFFET_JOURS * 86_400_000) },
      },
      select: SELECTION_NOTIFICATION,
      take: 100,
    });
  } catch (err) {
    if (tableAbsente(err)) return 0;
    throw err;
  }
  let partis = 0;
  for (const l of lignes) {
    if ((await envoyerEmailNotification(l, maintenant)).parti) partis += 1;
  }
  return partis;
}

/** Bouton « Renvoyer l'e-mail de notification » de la fiche. Rien ne part si l'e-mail est déjà parti. */
export async function renvoyerEmailNotification(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  let ligne:
    | (DonneesNotification & { emailNotifEnvoyeAt: Date | null; emailEffetEnvoyeAt: Date | null })
    | null = null;
  try {
    ligne = await prisma.apporteurResiliation.findUnique({
      where: { apporteurId },
      select: { ...SELECTION_NOTIFICATION, emailNotifEnvoyeAt: true, emailEffetEnvoyeAt: true },
    });
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  if (!ligne) return { ok: false, message: "Aucune résiliation notifiée pour cet apporteur." };
  if (ligne.emailNotifEnvoyeAt)
    return { ok: false, message: "L'e-mail de notification est déjà parti : rien à renvoyer." };
  if (ligne.emailEffetEnvoyeAt)
    return {
      ok: false,
      message:
        "L'e-mail de prise d'effet est déjà parti : l'apporteur est prévenu par écrit, la notification ne sera pas renvoyée après coup.",
    };
  const r = await envoyerEmailNotification(ligne, maintenant);
  if (r.enAttente)
    return {
      ok: false,
      message:
        "L'e-mail de notification attend une validation dans la corbeille des e-mails : rien à renvoyer, approuvez-le ou rejetez-le là-bas.",
    };
  return r.parti
    ? { ok: true, message: "E-mail de notification renvoyé." }
    : {
        ok: false,
        message: `L'e-mail de notification n'a pas pu partir (${r.resultat}). Il sera retenté demain.`,
      };
}

/** Temps 1 : la notification écrite. Le statut reste « signe » (sauf effet immédiat, 11.2 et 12.5). */
export async function notifierResiliation(e: {
  apporteurId: string;
  adminId: string;
  initiative: InitiativeResiliation;
  fondement: FondementResiliation;
  notifieeLe: Date;
  miseEnDemeureLe?: Date | null;
  motif?: string | null;
  maintenant?: Date;
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const maintenant = e.maintenant ?? new Date();
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: e.apporteurId },
    select: { id: true, statut: true, prenom: true, email: true },
  });
  if (!a) return { ok: false, message: "Apporteur introuvable." };
  if (!(STATUTS_RESILIABLES as readonly string[]).includes(a.statut))
    return { ok: false, message: "Seul un contrat signé peut être résilié." };
  const plan = planNotificationResiliation({ ...e, maintenant });
  if (!plan.ok) return plan;
  const motif = (e.motif ?? "").trim().slice(0, 1000) || null;
  const miseEnDemeureLe = e.fondement === "11.2" ? (e.miseEnDemeureLe ?? null) : null;

  const cree = await prisma.$transaction(async (tx) => {
    const deja = await tx.apporteurResiliation.findUnique({
      where: { apporteurId: e.apporteurId },
      select: { executeeAt: true },
    });
    if (deja) return false;
    await tx.apporteurResiliation.create({
      data: {
        apporteurId: e.apporteurId,
        initiative: e.initiative,
        fondement: e.fondement,
        notifieeLe: e.notifieeLe,
        effetLe: plan.effetLe,
        miseEnDemeureLe,
        motif,
        parId: e.adminId,
      },
    });
    await tx.activityLog.create({
      data: {
        adminUserId: e.adminId,
        action: "apporteur.resiliation_notifiee",
        targetType: "apporteur_reseau",
        targetId: e.apporteurId,
        changes: {
          initiative: e.initiative,
          fondement: e.fondement,
          notifieeLe: e.notifieeLe.toISOString(),
          effetLe: plan.effetLe.toISOString(),
          miseEnDemeureLe: miseEnDemeureLe?.toISOString() ?? null,
          motif,
        } as object,
      },
    });
    return true;
  });
  if (!cree) return { ok: false, message: "Une résiliation est déjà notifiée pour cet apporteur." };

  // D9 (page provisoire) : une DÉMISSION retire tout de suite la page provisoire (pas la définitive, qui suit la règle
  // du préavis : retrait à la prise d'effet). Jamais bloquant : la résiliation est actée.
  if (e.initiative === "apporteur") {
    try {
      const provisoire = await prisma.teamMember.findUnique({
        where: { apporteurReseauId: e.apporteurId },
        select: { provisoireEnLigneAt: true },
      });
      if (provisoire?.provisoireEnLigneAt) {
        const { retirerPageEtCouperLesDemandes } = await import("./page-provisoire-retrait");
        const retrait = await retirerPageEtCouperLesDemandes(
          e.apporteurId,
          e.adminId,
          "demission",
          maintenant,
        );
        // `{ ok: false }` ne lève pas : le retrait n'a pas abouti, mais la fiche ne doit pas rester en cache.
        if (!retrait.ok) {
          signalerErreurReseau("résiliation : retrait de la page provisoire refusé", retrait);
          await revaliderFicheApresResiliation(e.apporteurId);
        }
      }
    } catch (err) {
      signalerErreurReseau("résiliation : retrait de la page provisoire", err);
      await revaliderFicheApresResiliation(e.apporteurId);
    }
  }

  // Le résultat est gardé : la fiche ne doit JAMAIS laisser croire que l'apporteur est prévenu
  // quand l'e-mail n'est pas parti (adresse vide, relais en panne, adresse bloquée).
  const envoiNotif = await envoyerEmailNotification(
    {
      apporteurId: e.apporteurId,
      initiative: e.initiative,
      fondement: e.fondement,
      notifieeLe: e.notifieeLe,
      effetLe: plan.effetLe,
      miseEnDemeureLe,
      motif,
    },
    maintenant,
  );
  const emailParti = envoiNotif.parti;
  const avisEmail = emailParti
    ? ""
    : envoiNotif.enAttente
      ? " L'e-mail de notification attend une validation dans la corbeille des e-mails : l'apporteur n'est pas encore prévenu tant qu'elle n'est pas approuvée."
      : " ⚠️ L'e-mail de notification n'est PAS parti : l'apporteur n'est pas encore prévenu par e-mail. Il est renvoyé automatiquement chaque jour ; vous pouvez aussi le renvoyer à la main depuis la fiche.";

  if (plan.immediat) {
    try {
      const r = await executerResiliation(e.apporteurId, plan.effetLe, maintenant);
      return r.ok
        ? { ok: true, message: `Résiliation notifiée, effet immédiat. ${r.message}${avisEmail}` }
        : r;
    } catch (err) {
      signalerErreurReseau("résiliation : prise d'effet immédiate", err);
      return {
        ok: true,
        message: `Résiliation notifiée ; la prise d'effet a échoué et sera reprise par le passage quotidien. Ne la saisissez pas une seconde fois.${avisEmail}`,
      };
    }
  }
  return {
    ok: true,
    message: `Résiliation enregistrée le ${jourLong(e.notifieeLe)} ; elle prendra effet le ${jourLong(plan.effetLe)}. ${precisionDernierJour(jourLong(dernierJourDuContrat(plan.effetLe)), jourLong(plan.effetLe))}${avisEmail || " L'e-mail de notification est parti."}`,
  };
}

// ── Reprise ──────────────────────────────────────────────────────────────

/** Art. 4.5 (contrat 2.3) : la reprise ne peut intervenir que dans les vingt-quatre mois suivant l'annulation. */
export const DELAI_REPRISE_MOIS = 24;

export function verifierReprise(e: {
  statutOrigine: string;
  montantOrigineCents: number | null;
  reprisesDejaCents: number;
  demandeeCents: number;
  motif: string;
  annulationLe: Date;
  maintenant: Date;
}): { ok: true } | { ok: false; message: string } {
  if (e.statutOrigine !== "versee")
    return { ok: false, message: "Une reprise ne porte que sur une commission déjà versée." };
  if (!Number.isInteger(e.demandeeCents) || e.demandeeCents <= 0)
    return { ok: false, message: "Indiquez un montant positif." };
  if (!e.motif.trim()) return { ok: false, message: "Indiquez le motif de la reprise." };
  const restant = (e.montantOrigineCents ?? 0) - e.reprisesDejaCents;
  if (e.demandeeCents > restant)
    return {
      ok: false,
      message: `La reprise ne peut dépasser ${euros(Math.max(0, restant))} (commission versée, moins les reprises déjà faites).`,
    };
  if (e.maintenant.getTime() > ajouterMois(e.annulationLe, DELAI_REPRISE_MOIS).getTime())
    return {
      ok: false,
      message: "Plus de vingt-quatre mois depuis l'annulation : reprise impossible (art. 4.5).",
    };
  // Des JOURS de Paris : la date du jour, saisie dans la console, est toujours admise.
  if (jourParis(e.annulationLe) > jourParis(e.maintenant))
    return { ok: false, message: "La date d'annulation ne peut pas être dans le futur." };
  return { ok: true };
}

/** « 150,50 » ou « 150.5 » → 15050 centimes ; `null` si ce n'est pas un montant. */
export function montantEnCentimes(brut: string): number | null {
  const s = brut.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Préfixe du champ `palier` d'une ligne de reprise : il porte l'id de la commission d'origine. */
export const PREFIXE_PALIER_REPRISE = "reprise-de:";

export async function enregistrerReprise(e: {
  commissionId: string;
  /** L'apporteur dont on ouvre la fiche : la commission doit être la sienne. */
  apporteurId?: string;
  demandeeCents: number;
  motif: string;
  /** Date de l'annulation (remboursement, avoir) ; par défaut aujourd'hui. */
  annulationLe?: Date;
  maintenant?: Date;
}): Promise<{ ok: true; message: string; repriseId?: string } | { ok: false; message: string }> {
  const maintenant = e.maintenant ?? new Date();
  let repriseId = undefined as string | undefined;
  const origine = await prisma.commissionApporteur.findUnique({
    where: { id: e.commissionId },
    select: {
      id: true,
      apporteurId: true,
      presentationId: true,
      statut: true,
      parrainage: true,
      montantCents: true,
      autofactureNumero: true,
      regleAppliquee: true,
      versionContrat: true,
    },
  });
  if (!origine || (e.apporteurId && origine.apporteurId !== e.apporteurId))
    return { ok: false, message: "Commission introuvable." };
  const deja = await prisma.commissionApporteur.findMany({
    where: { apporteurId: origine.apporteurId, palier: `${PREFIXE_PALIER_REPRISE}${origine.id}` },
    select: { montantCents: true },
  });
  const reprisesDejaCents = deja.reduce((s, r) => s + Math.abs(r.montantCents ?? 0), 0);
  const verdict = verifierReprise({
    statutOrigine: origine.statut,
    montantOrigineCents: origine.montantCents,
    reprisesDejaCents,
    demandeeCents: e.demandeeCents,
    motif: e.motif,
    annulationLe: e.annulationLe ?? maintenant,
    maintenant,
  });
  if (!verdict.ok) return verdict;
  const motif = e.motif.trim().slice(0, 500);
  const refusTardif = await prisma.$transaction(
    async (tx) => {
      // Relecture de a1 (09/10) : deux passages concurrents (ou un clic et un passage) ne reprennent
      // pas deux fois. Verrou par commission d'origine, puis RELECTURE des reprises sous le verrou.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reprise:${origine.id}`}))`;
      const sousVerrou = await tx.commissionApporteur.findMany({
        where: {
          apporteurId: origine.apporteurId,
          palier: `${PREFIXE_PALIER_REPRISE}${origine.id}`,
        },
        select: { montantCents: true },
      });
      const dejaSousVerrou = sousVerrou.reduce((s, r) => s + Math.abs(r.montantCents ?? 0), 0);
      if (dejaSousVerrou !== reprisesDejaCents) {
        const v = verifierReprise({
          statutOrigine: origine.statut,
          montantOrigineCents: origine.montantCents,
          reprisesDejaCents: dejaSousVerrou,
          demandeeCents: e.demandeeCents,
          motif: e.motif,
          annulationLe: e.annulationLe ?? maintenant,
          maintenant,
        });
        if (!v.ok) return v;
      }
      // `factureId` n'a pas de clé étrangère : la ligne de reprise porte son propre identifiant, la
      // ligne d'origine est conservée telle quelle (art. 4.5) et la contrainte d'unicité est tenue.
      const creee = await tx.commissionApporteur.create({
        data: {
          apporteurId: origine.apporteurId,
          presentationId: origine.presentationId,
          factureId: randomUUID(),
          parrainage: origine.parrainage,
          activite: "reprise",
          palier: `${PREFIXE_PALIER_REPRISE}${origine.id}`,
          factureHtCents: 0,
          montantCents: -e.demandeeCents,
          statut: "reprise",
          // Relevé mensuel : la reprise garde la règle de la commission d'origine (aucun calcul).
          regleAppliquee: origine.regleAppliquee,
          versionContrat: origine.versionContrat,
        },
        select: { id: true },
      });
      repriseId = creee?.id;
      const a = await tx.apporteurReseau.findUnique({
        where: { id: origine.apporteurId },
        select: { noteInterne: true },
      });
      const ligne = `[${maintenant.toISOString().slice(0, 10)}] Reprise de ${euros(e.demandeeCents)} sur une commission versée${origine.autofactureNumero ? ` (${origine.autofactureNumero})` : ""} : ${motif}`;
      await tx.apporteurReseau.update({
        where: { id: origine.apporteurId },
        data: { noteInterne: [a?.noteInterne, ligne].filter(Boolean).join("\n").slice(0, 5000) },
      });
      return null;
    },
    { timeout: 15_000 },
  );
  if (refusTardif) return refusTardif;
  return {
    ok: true,
    ...(repriseId ? { repriseId } : {}),
    message: `Reprise de ${euros(e.demandeeCents)} enregistrée : elle sera déduite de la prochaine autofacture de cet apporteur.`,
  };
}

/**
 * Revalide `/fr/equipe/<slug>`, `/fr/equipe`, l'accueil (`/fr`, où figure la carte) et les pages de zone de la
 * personne après la transaction de résiliation. Ne lève jamais.
 */
async function revaliderFicheApresResiliation(apporteurId: string): Promise<void> {
  try {
    const m = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { slug: true, departmentCode: true, citySlug: true, afficherVille: true },
    });
    if (!m?.slug) return;
    await revaliderCheminsDepuisLeWorker([
      `/fr/equipe/${m.slug}`,
      "/fr/equipe",
      "/fr",
      ...cheminsZoneCollaborateur(m),
    ]);
  } catch (err) {
    signalerErreurReseau("résiliation : revalidation de la fiche", err);
  }
}
