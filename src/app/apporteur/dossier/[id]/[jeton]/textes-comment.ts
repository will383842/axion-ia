// Les lignes de « Comment ça se passe » (déclaration d'entreprise). Module SERVEUR : la page
// les calcule et les passe en props au composant client, qui n'importe donc ni ces textes ni
// `regle-attribution` (budget de poids du bucket « Routes /apporteur/dossier »).
// Vouvoiement, aucun engagement de délai. Textes inchangés (déplacés tels quels).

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
    "Si elle n'est pas validée, elle reste ensuite trente jours au repos : personne d'autre ne peut la déclarer, et vous pouvez la déclarer à nouveau après un nouveau contact avec elle, daté après la fin de la réservation.",
    "Si elle a déjà été présentée ou nous est déjà connue, nous vous le disons.",
    "Une commission est due quand le client a payé la totalité de sa commande.",
  ] as const;

/** Les lignes à afficher, selon la règle de l'apporteur (`regleDe`). */
export function lignesComment(
  regle: RegleAttribution,
  protectionMois: number,
  reservationJours: number,
): readonly string[] {
  return regle === "rendez_vous"
    ? commentRendezVous(reservationJours, protectionMois)
    : comment(protectionMois);
}
