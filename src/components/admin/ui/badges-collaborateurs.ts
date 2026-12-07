/**
 * Pastille du menu « Collaborateurs » : module PUR. Égalité EXACTE sur l'adresse, comme les autres pastilles.
 * Elle porte deux nombres : les fiches « à valider » (ce qu'il RESTE à relire) et les demandes d'une
 * page non rappelées (règle #12, calculée à la lecture ; ni Telegram, ni e-mail).
 */

export interface CollaborateursCountsProp {
  aValider: number;
  demandesNonRappelees?: number;
}

export function badgeCollaborateurs(
  href: string,
  base: string,
  c: CollaborateursCountsProp | undefined,
): { count: number; tone: "warn"; label: string } | null {
  if (!c || href !== `${base}/collaborateurs`) return null;
  const demandes = c.demandesNonRappelees ?? 0;
  if (c.aValider <= 0 && demandes <= 0) return null;
  const morceaux: string[] = [];
  if (c.aValider > 0) morceaux.push(`À valider : ${c.aValider}`);
  if (demandes > 0) morceaux.push(`Demandes d'une page non rappelées : ${demandes}`);
  return { count: c.aValider + demandes, tone: "warn", label: morceaux.join(" · ") };
}
