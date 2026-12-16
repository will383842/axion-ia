/**
 * Bornes des périodes de dépenses, à l'HEURE DE PARIS (lot C8a du plan J).
 *
 * Avant : « mois » = 1er du mois à minuit UTC (donc 1 h ou 2 h du matin à Paris), si bien qu'une
 * dépense posée entre minuit et 1 h/2 h, heure de Paris, le 1er était comptée dans le mois
 * précédent. Ici : minuit de Paris, été comme hiver. Module PUR (aucun accès base).
 */

const FUSEAU = "Europe/Paris";

export interface PeriodesDepenses {
  /** 7 jours glissants : maintenant − 7 × 24 h (une durée, pas une date calendaire). */
  readonly depuis7j: Date;
  /** Lundi 00:00 (Paris) de la semaine ISO en cours. */
  readonly debutSemaine: Date;
  /** Étiquette ISO de cette semaine, ex. « 2026-W50 » (celle des rapports de l'équipe). */
  readonly semaineIso: string;
  /** Minuit (Paris) du jour en cours : un jour de 23 h ou de 25 h lors des changements d'heure. */
  readonly debutJour: Date;
  /** Le 1er du mois à 00:00 (Paris). */
  readonly debutMois: Date;
  /** Étiquette du mois, ex. « 2026-12 ». */
  readonly moisParis: string;
}

interface JourParis {
  readonly a: number;
  readonly m: number;
  readonly j: number;
}

function partiesParis(d: Date): JourParis & { h: number; mi: number; s: number } {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: FUSEAU,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const v: Record<string, number> = {};
  for (const p of f.formatToParts(d)) if (p.type !== "literal") v[p.type] = Number(p.value);
  return { a: v.year!, m: v.month!, j: v.day!, h: v.hour!, mi: v.minute!, s: v.second! };
}

/** Décalage de Paris par rapport à UTC à cet instant, en millisecondes (+1 h hiver, +2 h été). */
function decalageParisMs(d: Date): number {
  const p = partiesParis(d);
  const local = Date.UTC(p.a, p.m - 1, p.j, p.h, p.mi, p.s);
  return local - Math.floor(d.getTime() / 1000) * 1000;
}

/** Instant UTC de minuit à Paris pour un jour calendaire donné. */
function minuitParis(a: number, m: number, j: number): Date {
  const naif = Date.UTC(a, m - 1, j);
  // Deux passes : le décalage se lit à l'instant visé, qui dépend lui-même du décalage.
  const premier = naif - decalageParisMs(new Date(naif));
  return new Date(naif - decalageParisMs(new Date(premier)));
}

function semaineIsoDe(a: number, m: number, j: number): string {
  // Algorithme ISO 8601 : la semaine appartient à l'année de son jeudi.
  const d = new Date(Date.UTC(a, m - 1, j));
  const jourSemaine = (d.getUTCDay() + 6) % 7; // lundi = 0
  d.setUTCDate(d.getUTCDate() - jourSemaine + 3); // jeudi de la semaine
  const anneeIso = d.getUTCFullYear();
  const premierJeudi = new Date(Date.UTC(anneeIso, 0, 4));
  const decalage = (premierJeudi.getUTCDay() + 6) % 7;
  premierJeudi.setUTCDate(premierJeudi.getUTCDate() - decalage + 3);
  const semaine = 1 + Math.round((d.getTime() - premierJeudi.getTime()) / (7 * 86_400_000));
  return `${anneeIso}-W${String(semaine).padStart(2, "0")}`;
}

export function periodesDepenses(maintenant: Date): PeriodesDepenses {
  const p = partiesParis(maintenant);
  const jourSemaine = (new Date(Date.UTC(p.a, p.m - 1, p.j)).getUTCDay() + 6) % 7;
  const lundi = new Date(Date.UTC(p.a, p.m - 1, p.j - jourSemaine));
  return {
    depuis7j: new Date(maintenant.getTime() - 7 * 24 * 60 * 60 * 1000),
    debutSemaine: minuitParis(lundi.getUTCFullYear(), lundi.getUTCMonth() + 1, lundi.getUTCDate()),
    semaineIso: semaineIsoDe(p.a, p.m, p.j),
    debutJour: minuitParis(p.a, p.m, p.j),
    debutMois: minuitParis(p.a, p.m, 1),
    moisParis: `${p.a}-${String(p.m).padStart(2, "0")}`,
  };
}
