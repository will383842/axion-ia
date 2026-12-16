/**
 * Pastille du menu « Collaborateurs » : module PUR. Égalité EXACTE sur l'adresse, comme les autres pastilles.
 */

export interface CollaborateursCountsProp {
  aValider: number;
}

export function badgeCollaborateurs(
  href: string,
  base: string,
  c: CollaborateursCountsProp | undefined,
): { count: number; tone: "warn"; label: string } | null {
  if (!c) return null;
  if (href === `${base}/collaborateurs` && c.aValider > 0)
    return { count: c.aValider, tone: "warn", label: `À valider : ${c.aValider}` };
  return null;
}
