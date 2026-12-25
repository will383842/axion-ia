/** Jours calendaires `AAAA-MM-JJ` : helpers purs, sans import (léger pour un composant serveur). */

/** Un sujet ne part pas plus d'un an après aujourd'hui. */
export const HORIZON_DEPLACEMENT_JOURS = 366;

const FORME_JOUR = /^\d{4}-\d{2}-\d{2}$/;

/** Vrai pour un jour calendaire réel `AAAA-MM-JJ` (« 2027-02-30 » est refusé). */
export function estJourCalendaire(valeur: unknown): valeur is string {
  if (typeof valeur !== "string" || !FORME_JOUR.test(valeur)) return false;
  const d = new Date(`${valeur}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valeur;
}

export function ecartEnJours(depuis: string, jusqua: string): number {
  return Math.round(
    (Date.parse(`${jusqua}T00:00:00Z`) - Date.parse(`${depuis}T00:00:00Z`)) / 86_400_000,
  );
}

export function plusJours(jour: string, n: number): string {
  return new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
