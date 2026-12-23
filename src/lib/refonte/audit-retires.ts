/**
 * Pages de niveau d'audit RETIRÉES (décision de Will du 22/12) : module PUR, sans import Node, lu par `proxy.ts`.
 *
 * Une page retirée ne répond jamais 404 : redirection permanente vers la page mère de l'audit (`/fr/audit`), dans la
 * MÊME langue. Une adresse qui n'a jamais existé reste en 404. Même méthode que `pour-retires.ts`.
 */

/** Slugs connus, retirés (le slug anglais de la même page compris : `/en/audit/strategic-eti`). */
export const SLUGS_AUDIT_RETIRES: ReadonlySet<string> = new Set([
  "strategique-eti",
  "strategic-eti",
]);

/**
 * `/fr/audit/<slug retiré>` ou `/en/audit/<slug retiré>` (slash final toléré) → page de l'audit de la même langue.
 * Tout autre chemin : `null`.
 */
export function redirectionAuditRetire(pathname: string): string | null {
  const m = /^\/(fr|en)\/audit\/([^/]+)\/?$/.exec(pathname);
  const [, langue, slug] = m ?? [];
  if (!langue || !slug || !SLUGS_AUDIT_RETIRES.has(slug)) return null;
  return `/${langue}/audit`;
}
