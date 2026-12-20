/**
 * Plan 365 — LE jour du plan : le jour civil de Paris. Un seul calcul, partagé par la cadence du
 * plan (`plan-365.ts`) et l'orchestrateur (comptes du jour, courbe du jour), pour qu'ils ne se
 * décalent plus d'une ou deux heures (UTC contre Paris).
 */

import { dayKeyInParis } from "@/lib/calendar-grid";

export function jourParis(maintenant: Date): string {
  return dayKeyInParis(maintenant);
}

/**
 * Minuit (heure de Paris) du jour civil de `maintenant`, en instant UTC. Écrit ici plutôt
 * qu'importé du domaine Qualiopi (cloisonnement). À minuit UTC, Paris affiche 01:00 (hiver)
 * ou 02:00 (été) : c'est le décalage ; le changement d'heure a lieu la nuit à 2-3 h.
 */
export function debutJourParis(maintenant: Date): Date {
  const minuitUtc = new Date(`${jourParis(maintenant)}T00:00:00.000Z`);
  const [h, m] = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(minuitUtc)
    .split(":")
    .map(Number);
  return new Date(minuitUtc.getTime() - ((h ?? 0) * 60 + (m ?? 0)) * 60_000);
}

/** Millisecondes écoulées depuis minuit (heure de Paris) : le jour du plan, partagé avec l'orchestrateur. */
export function msDepuisDebutJourParis(maintenant: Date): number {
  return Math.max(0, maintenant.getTime() - debutJourParis(maintenant).getTime());
}
