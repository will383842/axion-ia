/**
 * Page d'audit RETIRÉE (décision du dirigeant, 12/2026) : module PUR, sans import Node, lu par `proxy.ts`.
 * Même principe que `pour-retires.ts`.
 *
 * Une page retirée ne répond jamais 404 : redirection permanente vers la page Audit de la MÊME langue.
 * Une adresse qui n'a jamais existé reste en 404.
 */

/** Slugs connus (français et anglais), retirés. */
export const SLUGS_AUDIT_RETIRES: ReadonlySet<string> = new Set([
  "strategique-eti",
  "strategic-eti",
]);

/**
 * `/fr/audit/<slug retiré>` ou `/en/audit/<slug retiré>` (slash final toléré) → page Audit de la même langue.
 * Sans préfixe de langue : page française, pour garder un seul saut. Tout autre chemin : `null`.
 */
export function redirectionAuditRetire(pathname: string): string | null {
  const m = /^(?:\/(fr|en))?\/audit\/([^/]+)\/?$/.exec(pathname);
  const slug = m?.[2];
  if (!slug || !SLUGS_AUDIT_RETIRES.has(slug)) return null;
  return `/${m?.[1] ?? "fr"}/audit`;
}
