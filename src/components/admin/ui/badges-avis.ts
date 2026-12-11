/**
 * Pastilles du groupe « Avis » du menu latéral : « à valider » = ce qu'il RESTE à modérer
 * (descend à zéro). Module PUR ; égalité EXACTE sur l'adresse, comme les autres pastilles.
 */

export interface AvisNavCountsProp {
  clients: number;
  collaborateurs: number;
}

export function badgeAvis(
  href: string,
  base: string,
  c: AvisNavCountsProp | undefined,
): { count: number; tone: "warn"; label: string } | null {
  if (!c) return null;
  if (href === `${base}/avis` && c.clients > 0)
    return { count: c.clients, tone: "warn", label: "avis clients à valider" };
  if (href === `${base}/avis/collaborateurs` && c.collaborateurs > 0)
    return { count: c.collaborateurs, tone: "warn", label: "avis collaborateurs à valider" };
  return null;
}
