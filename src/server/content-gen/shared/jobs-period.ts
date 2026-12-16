/**
 * Période du journal des générations : deux dates « AAAA-MM-JJ » saisies à
 * l'écran → bornes de requête, au minuit de PARIS (la colonne « Date » affiche l'heure de Paris). Module pur, sans accès base.
 *
 * La date de fin est INCLUSE : on borne au lendemain 00:00 (exclusif), sinon
 * « jusqu'au 15 » perdrait toute la journée du 15.
 */

/** Décalage de Paris par rapport à UTC (ms) à l'instant donné. */
function decalageParis(t: number): number {
  const p: Record<string, number> = {};
  for (const part of new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(t))) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  return (
    Date.UTC(p["year"]!, p["month"]! - 1, p["day"]!, p["hour"]!, p["minute"]!, p["second"]!) - t
  );
}

/** Instant UTC du minuit de Paris (les bascules d'heure ont lieu à 2 h/3 h, jamais à minuit). */
function minuitParis(jourUtc: number): Date {
  const approx = jourUtc - decalageParis(jourUtc);
  return new Date(jourUtc - decalageParis(approx));
}

export interface BornesPeriode {
  readonly gte?: Date;
  readonly lt?: Date;
}

/** Date AAAA-MM-JJ réelle (refuse « 2026-02-31 »), sinon `null`. */
export function lireJour(valeur: string | undefined): Date | null {
  if (!valeur || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return null;
  const d = new Date(`${valeur}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10) === valeur ? d : null;
}

export function periodeVersBornes(
  debut: string | undefined,
  fin: string | undefined,
): BornesPeriode {
  const d = lireJour(debut);
  const f = lireJour(fin);
  return {
    ...(d ? { gte: minuitParis(d.getTime()) } : {}),
    // Jour calendaire suivant D'ABORD, puis son minuit (un jour peut durer 23 h ou 25 h).
    ...(f
      ? { lt: minuitParis(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate() + 1)) }
      : {}),
  };
}
