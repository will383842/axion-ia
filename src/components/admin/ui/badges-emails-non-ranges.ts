/**
 * Pastille de l'entrée « E-mails non rangés » : module PUR (patron de `badges-demandes.ts`).
 * Égalité EXACTE sur l'adresse. Le nombre est déjà calculé pour le rôle connecté.
 */
export function badgeEmailsNonRanges(
  href: string,
  base: string,
  nombre: number | undefined,
): { count: number; tone: "warn"; label: string } | null {
  if (!nombre || nombre < 0 || href !== `${base}/contacts/emails-non-ranges`) return null;
  return {
    count: nombre,
    tone: "warn",
    label: nombre > 1 ? "e-mails non rangés à traiter" : "e-mail non rangé à traiter",
  };
}
