/**
 * Plan 365 : étalement des sujets du jour (C20, module PUR). ÉTEINT par défaut : seul
 * `CONTENT_PLAN_365_ETALEMENT` valant exactement « true » l'allume. Éteint, toutes les places du jour
 * sont ouvertes dès minuit et un tick (toutes les 15 min) en prend une au plus : cinq sujets peuvent
 * partir en un peu plus d'une heure si le plafond général du jour est haut.
 *
 * Allumé, les places s'ouvrent une à une sur les 24 h de Paris, par la courbe anti-rafale déjà
 * utilisée pour les campagnes : à 5 par jour, vers 0 h, 4 h 48, 9 h 36, 14 h 24 et 19 h 12. Il
 * n'augmente jamais le nombre de sujets du jour. Après une panne, les places déjà ouvertes se
 * rattrapent, une par tick.
 */
import { computeCampaignTickBudget } from "../scheduler/anti-burst";

export const ENV_PLAN_365_ETALEMENT = "CONTENT_PLAN_365_ETALEMENT";

export function etalementPlan365Allume(env: Readonly<Record<string, string | undefined>>): boolean {
  return env[ENV_PLAN_365_ETALEMENT] === "true";
}

/** Places du jour ouvertes à cette heure : `parJour` si l'étalement est éteint, jamais plus. */
export function placesOuvertes(
  env: Readonly<Record<string, string | undefined>>,
  parJour: number,
  msDepuisMinuitParis: number,
): number {
  if (!etalementPlan365Allume(env)) return parJour;
  return computeCampaignTickBudget({
    dailyTarget: parJour,
    createdToday: 0,
    msSinceStartOfDay: msDepuisMinuitParis,
    antiBurstEnabled: true,
  });
}
