/**
 * Pastille de l'entrée « Demandes reçues » : module PUR (patron de `badges-collaborateurs.ts`).
 * Égalité EXACTE sur l'adresse. Rien à zéro ; sinon le nombre de demandes à rappeler maintenant
 * (qui inclut les clients non recontactés). Aucun e-mail, aucun Telegram : calcul à la lecture.
 */

export interface DemandesCountsProp {
  maintenant: number;
  nonRecontactes: number;
}

export function badgeDemandes(
  href: string,
  base: string,
  c: DemandesCountsProp | undefined,
): { count: number; tone: "warn" | "danger"; label: string } | null {
  if (!c || href !== `${base}/collaborateurs/demandes` || c.maintenant <= 0) return null;
  if (c.nonRecontactes > 0) {
    const m = c.nonRecontactes;
    return {
      count: c.maintenant,
      tone: "danger",
      label: `À rappeler maintenant : ${c.maintenant}, dont ${m} client${m > 1 ? "s" : ""} non recontacté${m > 1 ? "s" : ""}`,
    };
  }
  return { count: c.maintenant, tone: "warn", label: `À rappeler maintenant : ${c.maintenant}` };
}
