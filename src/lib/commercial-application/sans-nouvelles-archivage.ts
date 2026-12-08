// « Sans nouvelles » : la règle d'archivage automatique à 30 jours, et celle du
// retour dès que la personne se manifeste (2026-12-08, décision du propriétaire).
//
// Rien n'est effacé : la fiche passe au statut « archivé » qui existe déjà, avec
// les marques de `archivage-auto-apporteurs.ts` ; « Désarchiver » la rouvre.
// Module PUR (lu par le passage du worker et par les tests).

import type { EtapeSuivi } from "./etape-suivi-apporteur";
import { derniereAction } from "./prochaine-etape-apporteur";
import type { SuiviInvitation } from "./relance-invitation";

/** Au bout de ce nombre de jours sans rien, la fiche est rangée. */
export const JOURS_ARCHIVAGE_SANS_NOUVELLES = 30;

const JOUR_MS = 24 * 60 * 60 * 1000;

type LienEnvoye = Extract<EtapeSuivi, { type: "lien-envoye" }>;

/**
 * Le dernier signe d'activité autour du lien : notre dernière action (envoi,
 * rappel) OU la dernière réponse de la personne. (L'onglet « Sans nouvelles »
 * ignore `reponse` ; l'archivage, lui, la lit : on ne range pas qui a répondu.)
 */
export function dateReference(e: LienEnvoye, suivi: SuiviInvitation | null): Date {
  const action = derniereAction(suivi, null) ?? e.le;
  const reponse = suivi?.reponse ?? null;
  return reponse && reponse.getTime() > action.getTime() ? reponse : action;
}

/** Cette personne est-elle à ranger : lien envoyé, échange non annulé, 30 jours sans rien ? */
export function aArchiverSansNouvelles(
  e: EtapeSuivi,
  suivi: SuiviInvitation | null,
  maintenant: Date,
): boolean {
  if (e.type !== "lien-envoye" || e.annule) return false;
  const jours = Math.floor((maintenant.getTime() - dateReference(e, suivi).getTime()) / JOUR_MS);
  return jours >= JOURS_ARCHIVAGE_SANS_NOUVELLES;
}

export type SigneDeVie = "etape" | "annule" | "action" | "candidature";

/**
 * Ce qui, depuis la marque d'archivage, prouve que la personne s'est manifestée.
 * `etape` est l'étape RECALCULÉE ; `derniereCandidature` est la candidature la
 * plus récente de la même empreinte (toutes lignes confondues).
 */
export function signeDeVieDepuis(
  marque: Date,
  e: EtapeSuivi,
  suivi: SuiviInvitation | null,
  derniereCandidature: Date | null,
): SigneDeVie | null {
  if (e.type !== "lien-envoye") return "etape";
  if (e.annule) return "annule";
  if (dateReference(e, suivi).getTime() > marque.getTime()) return "action";
  if (derniereCandidature && derniereCandidature.getTime() > marque.getTime()) return "candidature";
  return null;
}
