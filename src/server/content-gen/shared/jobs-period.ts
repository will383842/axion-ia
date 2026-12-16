/**
 * Période du journal des générations : deux dates « AAAA-MM-JJ » saisies à
 * l'écran → bornes de requête (UTC). Module pur, sans accès base.
 *
 * La date de fin est INCLUSE : on borne au lendemain 00:00 (exclusif), sinon
 * « jusqu'au 15 » perdrait toute la journée du 15.
 */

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
    ...(d ? { gte: d } : {}),
    ...(f ? { lt: new Date(f.getTime() + 24 * 3600 * 1000) } : {}),
  };
}
