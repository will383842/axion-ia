/**
 * Clé Redis du marqueur d'un seuil de plafond Claude (jour / mois de Paris). Module léger, sans
 * lecture du registre : partagé par `blog-claude-alertes-plafond` (message à 80 % / 100 %) et par
 * les alertes C33, pour qu'un seul message parte par seuil et par période.
 */
import { jourParis } from "../plan-365/jour";

export type PeriodePlafond = "jour" | "mois";
export type SeuilPlafond = 80 | 100;

export function clePlafondAlerte(
  periode: PeriodePlafond,
  seuil: SeuilPlafond,
  maintenant: Date,
): string {
  const jour = jourParis(maintenant);
  return `blog-claude:plafond-alerte:${periode}:${seuil}:${periode === "jour" ? jour : jour.slice(0, 7)}`;
}
