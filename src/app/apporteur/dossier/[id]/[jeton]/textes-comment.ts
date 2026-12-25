// Les lignes de « Comment ça se passe » (déclaration d'entreprise). Module SERVEUR : la page
// les calcule et les passe en props au composant client, qui n'importe donc ni ces textes ni
// `regle-attribution` (budget de poids du bucket « Routes /apporteur/dossier »).
// Vouvoiement, aucun engagement de délai. Textes inchangés (déplacés tels quels).

import { PHRASE_REPOS_TRENTE_JOURS } from "@/features/apporteurs-reseau/phrase-repos-trente-jours";
import type { RegleAttribution } from "@/features/apporteurs-reseau/regle-attribution";

export const comment = (mois: number) =>
  [
    "Après votre déclaration, nous prenons contact avec l'entreprise de votre part.",
    `Cet établissement vous est réservé ${mois} mois à compter de votre déclaration. Si vous avez rencontré la direction de l'entreprise, écrivez-nous : nous pouvons étendre votre réservation à toute l'entreprise.`,
    "Si elle a déjà été présentée ou nous est déjà connue, nous vous le disons.",
    "Toute commande signée pendant cette période vous est commissionnée, dès que le client a payé l'intégralité, même si la prestation n'est pas encore livrée.",
  ] as const;
// Lot 7b — validation par rendez-vous (contrat ≥ 2.8, interrupteur allumé) SEULEMENT. Les
// apporteurs sous le contrat 2.6 gardent `comment` ci-dessus, mot pour mot. Aucun objectif,
// aucun nombre, aucune relance. ⚠️ À RELIRE par le dirigeant (liste dans la PR).
export const commentRendezVous = (jours: number, mois: number) =>
  [
    "Après votre déclaration, nous prenons contact avec l'entreprise de votre part. Dès ce premier contact, nous lui disons que vous nous l'avez signalée.",
    `Cette entreprise vous est gardée ${jours} jours à compter de votre déclaration.`,
    `Elle est validée à votre nom dès qu'un premier rendez-vous avec Axion-IA.com a eu lieu, s'il a été pris pendant ces ${jours} jours. Les ${mois} mois pendant lesquels elle vous est rattachée partent alors du jour de ce rendez-vous.`,
    `Une commande signée pendant ces ${jours} jours compte aussi.`,
    "Un rendez-vous annulé par Axion-IA.com compte comme tenu.",
    PHRASE_REPOS_TRENTE_JOURS,
    "Si elle a déjà été présentée ou nous est déjà connue, nous vous le disons.",
    "Une commission est due quand le client a payé la totalité de sa commande.",
  ] as const;

// Contrat 2.11 (validation par la RÉSERVATION du rendez-vous), servi SEULEMENT à un apporteur qui a signé la 2.11
// quand `reservationSuffitActive()` (calcul serveur, `VueEntreprises`). Chaque ligne suit une clause :
//   1. art. 3.2 « Validation par la réservation d'un rendez-vous » : définitive à la réservation du premier rendez-vous,
//      faite pendant la réservation provisoire ; il peut se tenir après le terme ; même reporté, annulé ou non tenu ;
//   2. art. 3.2 : ne vaut pas réservation celle que l'apporteur (ou son compte) fait lui-même ;
//   3. art. 3.4 : 6 mois à compter du jour de la réservation du rendez-vous ;
//   4. art. 3.2 « Constat et information » : la validation résulte de la réservation ou de la commande elles-mêmes ;
//   5. art. 3.2 « Délai restant » : le nombre de jours restants est indiqué dans l'espace ;
//   6. art. 3.2 « Fin de la réservation provisoire » : trente jours de repos (phrase partagée avec l'e-mail) ;
//   7. art. 4 : commission quand le client a payé la totalité.
export const commentReservation = (jours: number, mois: number) =>
  [
    "Après votre déclaration, nous prenons contact avec l'entreprise de votre part. Dès ce premier contact, nous lui disons que vous nous l'avez signalée.",
    `Cette entreprise vous est gardée ${jours} jours à compter de votre déclaration.`,
    `Elle est validée à votre nom dès qu'un premier rendez-vous avec Axion-IA.com est réservé pendant ces ${jours} jours. Le rendez-vous peut avoir lieu plus tard, et la validation reste acquise même s'il est ensuite reporté, annulé ou n'a pas lieu. Les ${mois} mois pendant lesquels elle vous est rattachée partent du jour de la réservation de ce rendez-vous.`,
    "Un rendez-vous que vous réservez vous-même, ou que quelqu'un réserve pour votre compte, ne compte pas.",
    `Une commande signée pendant ces ${jours} jours compte aussi.`,
    "Votre espace indique le nombre de jours qu'il reste.",
    PHRASE_REPOS_TRENTE_JOURS,
    "Si elle a déjà été présentée ou nous est déjà connue, nous vous le disons.",
    "Une commission est due quand le client a payé la totalité de sa commande.",
  ] as const;

/**
 * Les lignes à afficher, selon la règle de l'apporteur (`regleDe`). `reservation2_11` : contrat signé en 2.11 ET
 * « la réservation suffit » en service (calcul serveur) ; faux par défaut, les textes anciens restent mot pour mot.
 */
export function lignesComment(
  regle: RegleAttribution,
  protectionMois: number,
  reservationJours: number,
  reservation2_11 = false,
): readonly string[] {
  if (reservation2_11) return commentReservation(reservationJours, protectionMois);
  // « reservation » sans la 2.11 (interrupteur éteint ou signataire d'avant) : le texte « rendez-vous », jamais celui de la 2.6.
  return regle === "rendez_vous" || regle === "reservation"
    ? commentRendezVous(reservationJours, protectionMois)
    : comment(protectionMois);
}
