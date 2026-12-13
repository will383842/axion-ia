// [DEM-1e] Dates et heures de Paris, formatées pour la rubrique. Aucune dépendance serveur.
const FUSEAU = "Europe/Paris";

function parties(d: Date, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormatPart[] {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, ...opts }).formatToParts(d);
}

/** « 07/12 » */
export function jjmm(d: Date): string {
  const p = parties(d, { day: "2-digit", month: "2-digit" });
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("day")}/${v("month")}`;
}

/** « 10 h 05 » */
export function hhmm(d: Date): string {
  const p = parties(d, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("hour")} h ${v("minute")}`;
}

/** « lundi 7 décembre » */
export function jourLong(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
}

/** Numéro du jour civil de Paris (pour comparer deux dates et compter les jours entre elles). */
export function numeroJourParis(d: Date): number {
  const p = parties(d, { year: "numeric", month: "2-digit", day: "2-digit" });
  const v = (t: string) => Number(p.find((x) => x.type === t)?.value ?? "0");
  return Math.floor(Date.UTC(v("year"), v("month") - 1, v("day")) / 86_400_000);
}

/** « demain » ou le nom du jour (« lundi ») ; au-delà de six jours, la date en toutes lettres. */
export function jourRelatif(fin: Date, maintenant: Date): string {
  const ecart = numeroJourParis(fin) - numeroJourParis(maintenant);
  if (ecart === 1) return "demain";
  if (ecart >= 2 && ecart <= 6) {
    return new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long" }).format(fin);
  }
  return jourLong(fin);
}

/** Même format que la file de Will : « 45 min », « 2 h 10 » (temps ouvré). */
export function dureeCourte(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}
