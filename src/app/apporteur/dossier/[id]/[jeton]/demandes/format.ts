// [DEM-1e] Dates et heures de Paris, formatées pour la rubrique. Aucune dépendance serveur.
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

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

/** Espace insécable : une heure ou une durée ne se coupe jamais en fin de ligne (« 17 h » / « 51 »). */
const NBSP = "\u00a0";

/** « 10 h 05 » (espaces insécables) */
export function hhmm(d: Date): string {
  const p = parties(d, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("hour")}${NBSP}h${NBSP}${v("minute")}`;
}

/** « lundi 7 décembre » */
export function jourLong(d: Date): string {
  const semaine = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long" });
  return `${semaine.format(d)} ${jourEnLettres(jourParisDe(d), false)}`;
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

/**
 * Durée lue par une personne : « 45 min », « 2 h », « 2 h 10 » ; au-delà de 36 h, des jours (« 3 jours »). Espaces
 * insécables. Même règle que le décompte de l'îlot client (`IlotAppel.tsx`), contrôlée par un test.
 */
export function dureeCourte(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}${NBSP}min`;
  if (m > 36 * 60) {
    // Au-delà de 36 h, l'arrondi donne toujours 2 jours ou plus : toujours « jours ».
    return `${Math.round(m / 1440)}${NBSP}jours`;
  }
  const reste = m % 60;
  return `${Math.floor(m / 60)}${NBSP}h${reste ? `${NBSP}${String(reste).padStart(2, "0")}` : ""}`;
}
