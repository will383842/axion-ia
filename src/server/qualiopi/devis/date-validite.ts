/**
 * Dates de validité d'un devis : calculs de jour civil en heure de Paris (le serveur tourne en UTC).
 * Module pur, sans `"use server"` : partagé par la fixation de la validité d'un brouillon et par la
 * prolongation de validité d'un devis envoyé ou expiré.
 */

export const JOUR_MS = 86_400_000;

/** Jour civil (heure de Paris) de `maintenant`, en millisecondes UTC à minuit. */
export function minuitParisUtc(maintenant: Date): number {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(maintenant);
  const [y, mo, d] = p.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, mo - 1, d);
}

/** Décalage de Paris par rapport à UTC (ms) à l'instant `t`. */
export function decalageParisMs(t: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(t));
  const g = (k: string) => Number(parts.find((x) => x.type === k)?.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - t;
}

/** Instant UTC de 23 h 59 min 59 s, HEURE DE PARIS, du jour civil `y-mo-d`. */
export function finDeJourneeParis(y: number, mo: number, d: number): Date {
  const naif = Date.UTC(y, mo - 1, d, 23, 59, 59);
  return new Date(naif - decalageParisMs(naif - decalageParisMs(naif)));
}

/** Lit un jour `AAAA-MM-JJ` ; rend `null` si le format est faux ou si la date n'existe pas. */
export function lireJourIso(s: string): { y: number; mo: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const verif = new Date(Date.UTC(y, mo - 1, d));
  if (verif.getUTCFullYear() !== y || verif.getUTCMonth() !== mo - 1 || verif.getUTCDate() !== d) {
    return null;
  }
  return { y, mo, d };
}

/** Durée de validité d'un devis créé ou révisé sans date saisie. */
export const JOURS_VALIDITE_DEVIS = 30;

/** 23 h 59 min 59 s, heure de Paris, du jour civil porté par `msMinuitUtc`. */
function finDuJour(msMinuitUtc: number): Date {
  const j = new Date(msMinuitUtc);
  return finDeJourneeParis(j.getUTCFullYear(), j.getUTCMonth() + 1, j.getUTCDate());
}

/**
 * Date de validité par défaut : la fin de la journée, 30 jours après le jour civil de Paris. Un devis
 * créé à 0 h 30 compte donc à partir de ce jour-là, pas de la veille encore en cours sur le serveur.
 */
export function dateValiditeParDefaut(maintenant: Date = new Date()): Date {
  return finDuJour(minuitParisUtc(maintenant) + JOURS_VALIDITE_DEVIS * JOUR_MS);
}

/**
 * « Valable jusqu'au [jour] » : la limite (EXCLUE) est minuit, heure de Paris, à la fin de ce jour,
 * quelle que soit l'heure enregistrée. Le jour est celui que le PDF, la page de signature et l'e-mail
 * impriment (jour UTC de la date enregistrée). Règle unique : signature, lien, relance, expiration.
 */
export function limiteValiditeDevis(dateValidite: Date): Date {
  const jourImprime = dateValidite.getTime() - (dateValidite.getTime() % JOUR_MS);
  return new Date(finDuJour(jourImprime).getTime() + 1000);
}

/** Vrai tant que le dernier jour de validité n'est pas terminé. */
export function devisDansSaValidite(dateValidite: Date, maintenant: Date): boolean {
  return maintenant.getTime() < limiteValiditeDevis(dateValidite).getTime();
}

/** Toute `dateValidite` antérieure à ce seuil (00:00 UTC du jour civil de Paris) est échue. */
export function seuilExpirationDevis(maintenant: Date): Date {
  return new Date(minuitParisUtc(maintenant));
}
