/**
 * P-sitemap-3 : date RÉELLE d'un plan dans l'index = la plus récente des dates qu'il publie (jamais dans le
 * futur). Aucune date connue : `null`, et l'index n'écrit pas de `<lastmod>` plutôt que d'en inventer une.
 */

/** La plus récente des dates lisibles et non futures, ou `null`. */
export function plusRecenteDate(
  valeurs: Iterable<unknown>,
  maintenant: number = Date.now(),
): string | null {
  let max: number | null = null;
  for (const v of valeurs) {
    const t = v instanceof Date ? v.getTime() : typeof v === "string" ? Date.parse(v) : NaN;
    if (Number.isFinite(t) && t <= maintenant && (max === null || t > max)) max = t;
  }
  return max === null ? null : new Date(max).toISOString();
}

/**
 * Date d'un plan lu par sa propre route (même calcul que ce que le robot lira). Une panne ou une réponse
 * autre que 200 rend `undefined` : l'appelant garde alors la date générale.
 */
export async function dateDuPlan(
  route: () => Response | Promise<Response>,
): Promise<string | null | undefined> {
  try {
    const r = await route();
    if (r.status !== 200) return undefined;
    const xml = await r.text();
    return plusRecenteDate(
      [...xml.matchAll(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/g)].map((x) => x[1]),
    );
  } catch {
    return undefined;
  }
}

/** Délai maximal de lecture d'UN plan : au-delà, l'index part avec la date générale. */
export const DELAI_DATE_PLAN_MS = 5_000;

/** Le résultat de `lecture`, ou `repli` si elle échoue ou dépasse le délai. Ne rejette jamais. */
export async function dansLeDelai<T>(
  lecture: Promise<T>,
  repli: T,
  ms: number = DELAI_DATE_PLAN_MS,
): Promise<T> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<T>((resoudre) => {
    minuteur = setTimeout(() => resoudre(repli), ms);
  });
  try {
    return await Promise.race([lecture.catch(() => repli), delai]);
  } finally {
    clearTimeout(minuteur);
  }
}
