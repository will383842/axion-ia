/** Petites conversions d'affichage du nouveau dessin, sans donnée inventée. */

import { dayKeyInParis } from "@/lib/calendar-grid";

const PARIS = "Europe/Paris";

/** Jours de calendrier (Paris) écoulés depuis `d`. */
export function joursDepuis(d: Date, maintenant: Date): number {
  const t = (x: Date) => Date.parse(`${dayKeyInParis(x)}T00:00:00Z`);
  return Math.max(0, Math.round((t(maintenant) - t(d)) / 86_400_000));
}

/** « 07/02 ». */
export function jourMois(d: Date): string {
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: PARIS });
}

/** Pour `FeuilleDate` : « janv. », « 12 » et la date en toutes lettres. */
export function feuille(d: Date): { mois: string; jour: string; dit: string } {
  return {
    mois: d.toLocaleDateString("fr-FR", { month: "short", timeZone: PARIS }),
    jour: d.toLocaleDateString("fr-FR", { day: "numeric", timeZone: PARIS }),
    dit: d.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: PARIS,
    }),
  };
}
