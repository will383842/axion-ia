/**
 * RÈGLE UNIQUE du « nouvel arrivant » : un collaborateur dont le contrat a été contresigné par Axion-IA.com
 * il y a MOINS de 60 jours. Fonctions PURES ; la lecture en base (statut, résiliation, effacement) est dans
 * `collaborateurs.ts` (`lireNouveauxArrivants`) et n'invente jamais de date.
 *
 * Le navigateur ne reçoit qu'un booléen (`FichePublique.nouvelArrivant`) : jamais la date.
 */

/** Durée de la mention, en jours. Une seule valeur, ici. */
export const JOURS_NOUVEL_ARRIVANT = 60;

/** Texte public, identique sur la carte, la liste, la légende et la page de la personne. */
export const MENTION_NOUVEL_ARRIVANT = "Vient de rejoindre Axion-IA.com";

const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

/** Date limite : toute contresignature strictement postérieure à celle-ci est « récente ». */
export function debutFenetreNouvelArrivant(maintenant: Date): Date {
  return new Date(maintenant.getTime() - JOURS_NOUVEL_ARRIVANT * MS_PAR_JOUR);
}

/**
 * Vrai si la contresignature date de moins de 60 jours. Sans date, date invalide ou date dans le futur : faux.
 */
export function estNouvelArrivant(
  contresigneLe: Date | null | undefined,
  maintenant: Date = new Date(),
): boolean {
  if (!(contresigneLe instanceof Date) || Number.isNaN(contresigneLe.getTime())) return false;
  const t = contresigneLe.getTime();
  return t <= maintenant.getTime() && t > debutFenetreNouvelArrivant(maintenant).getTime();
}
