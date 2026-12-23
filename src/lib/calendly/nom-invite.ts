// Le NOM d'un invité Calendly, tel que l'API ou la charge brute le portent (audit PR 3285, 2026-12-07).
//
// Les types d'événement apporteur demandent désormais le prénom et le nom dans DEUX champs. Calendly
// rend alors `first_name` et `last_name` sur l'invité ; `name` peut être absent (ou ne porter qu'une
// partie). Règle unique, pour toute lecture du nom d'un invité :
//   · `first_name` + `last_name` (l'un ou l'autre suffit), espaces normalisés ;
//   · sinon `name` (type d'événement à champ unique) ;
//   · sinon `null`.
// Module pur : aucune dépendance (lu par le worker, les routes et les tests).

const texte = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t ? t : null;
};

export function nomDeLInvite(invitee: unknown): string | null {
  if (!invitee || typeof invitee !== "object" || Array.isArray(invitee)) return null;
  const i = invitee as Record<string, unknown>;
  const separes = [texte(i["first_name"]), texte(i["last_name"])].filter(
    (x): x is string => x !== null,
  );
  if (separes.length > 0) return separes.join(" ");
  return texte(i["name"]);
}
