/**
 * Libellés d'heure et de date du régime garde (heure de Paris). Module pur, sans base ni file : importable partout
 * (e-mail à l'apporteur, passage planifié) sans tirer le moteur.
 */
const FUSEAU = "Europe/Paris";

/** Jours de Paris « AAAA-MM-JJ ». */
export function jourParis(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSEAU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** « 18 h 00 » le jour même, sinon « jeudi 17 décembre à 11 h 00 » (heure de Paris). */
export function libelleLimite(limite: Date, maintenant: Date): string {
  const p = new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(limite);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  const hhmm = `${v("hour")} h ${v("minute")}`;
  if (jourParis(limite) === jourParis(maintenant)) return hhmm;
  const jour = new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(limite);
  return `${jour} à ${hhmm}`;
}

/** « 14 février 2027 », heure de Paris. */
export function libelleDate(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/**
 * Premier instant où l'entreprise redevient déclarable : l'instant qui suit `fin_at` (23:59:59.999 du dernier jour,
 * heure de Paris), donc minuit du jour suivant. Jamais « fin + 24 h » : le jour du changement d'heure en compte 23 ou 25.
 *
 * ⚠️ HYPOTHÈSE : `fin_at` vaut toujours 23:59:59.999 (Paris), fin de journée (`finReservation`). Si `fin_at` tombe en cours
 * de journée (ex. futur passage à 6 mois : `ajouterMois(debut_at, 6)` avec `debut_at` = 18 h), le message dirait
 * « Déclarable à partir du J » alors que le refus dure jusqu'au soir du J. Le lot qui écrira ce passage doit poser
 * `fin_at` en fin de jour de Paris, OU cette fonction doit prendre le lendemain calendaire de `fin`.
 * Source unique du message de refus (« Déclarable à partir du JJ/MM ») ET de l'e-mail de reprise.
 */
export function premierJourDeclarable(fin: Date): Date {
  return new Date(fin.getTime() + 1);
}
