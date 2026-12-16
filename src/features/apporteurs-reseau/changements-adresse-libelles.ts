/**
 * Changements d'adresse e-mail vus depuis la console (lot 4 du plan `PLAN-CHANGEMENT-EMAIL-APPORTEUR-2026-12-12`) :
 * les libellés et les règles PURES (aucun accès à la base, à l'horloge ni à l'environnement), pour les tester
 * et pour les partager entre le bloc de la fiche et l'alerte de l'écran de validation d'IBAN.
 */

import { FENETRE_ALERTE_IBAN_MS } from "./changement-email-regles";

/** Libellé de l'état d'une demande, en français simple (jamais le code interne). */
const LIBELLE_STATUT: Readonly<Record<string, string>> = {
  a_confirmer: "En attente de confirmation",
  confirmee: "Changée",
  opposee: "Contestée par l'apporteur (« Ce n'est pas moi »)",
  annulee: "Annulée par l'apporteur",
  remplacee: "Remplacée par une autre demande",
  expiree: "Expirée (24 h sans confirmation)",
  abandonnee: "Abandonnée (adresse déjà prise ou fiche modifiée entre-temps)",
  annulee_retour: "Remise en arrière (« Ce n'est pas moi » après le changement)",
};

export function libelleStatutChangementAdresse(statut: string): string {
  return LIBELLE_STATUT[statut] ?? "État inconnu";
}

/** Qui a fait la demande : l'apporteur depuis son espace, ou un administrateur depuis la console. */
export function libelleAuteurChangementAdresse(
  origine: string,
  nomAdmin: string | null | undefined,
): string {
  if (origine === "console")
    return nomAdmin ? `Console : ${nomAdmin}` : "Console : un administrateur";
  return "L'apporteur, depuis son espace";
}

/**
 * L'alerte orange de l'écran de validation d'IBAN : l'adresse a changé il y a MOINS de 30 jours (la demande
 * d'IBAN est refusée pendant 7 jours, mais une demande déjà ouverte avant, ou créée par la console, doit être
 * regardée avec méfiance bien plus longtemps : l'administrateur peut valider jusqu'à 72 h après, et un pirate
 * patient attend). `date` est celle du changement effectif (la confirmation, ou l'opposition d'un retour en
 * arrière). Strict : à 30 jours pile, plus d'alerte.
 */
export function adresseChangeeRecemment(date: Date | null, maintenant: Date): boolean {
  if (!date) return false;
  const ecart = maintenant.getTime() - date.getTime();
  return ecart >= 0 && ecart < FENETRE_ALERTE_IBAN_MS;
}
