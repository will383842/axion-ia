/**
 * Pages « L'IA pour <public> » RETIRÉES (décision de Will du 22/12) : module PUR, sans import Node, lu par `proxy.ts`.
 *
 * Une page retirée ne répond jamais 404 : redirection permanente vers l'accueil de la MÊME langue (il n'existe pas de
 * page mère `/fr/pour`). Une adresse qui n'a jamais existé reste en 404.
 */

/** Slugs connus, retirés. */
export const SLUGS_POUR_RETIRES: ReadonlySet<string> = new Set(["eti", "grands-groupes"]);

/**
 * `/fr/pour/<slug retiré>` ou `/en/pour/<slug retiré>` (slash final toléré) → accueil de la même langue.
 * Tout autre chemin : `null`.
 */
export function redirectionPourRetire(pathname: string): string | null {
  const m = /^\/(fr|en)\/pour\/([^/]+)\/?$/.exec(pathname);
  const [, langue, slug] = m ?? [];
  if (!langue || !slug || !SLUGS_POUR_RETIRES.has(slug)) return null;
  return `/${langue}`;
}
