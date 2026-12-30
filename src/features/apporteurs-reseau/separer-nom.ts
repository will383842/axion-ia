// Module PUR : lu par la console et par le worker (envoi des prospects au CRM).

/** Un seul mot : il va dans le prénom. */
export function separerNom(complet: string): { prenom: string; nom: string } {
  const mots = complet.trim().split(/\s+/).filter(Boolean);
  if (mots.length <= 1) return { prenom: mots[0] ?? "", nom: "" };
  return { prenom: mots[0]!, nom: mots.slice(1).join(" ") };
}
