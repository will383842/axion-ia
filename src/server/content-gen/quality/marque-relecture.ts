/**
 * Marque « relecture humaine obligatoire » d'un article de la chaîne éditoriale (`chaine` dans la
 * sortie du job). Une marque abîmée ne laisse jamais publier : clé `chaine` absente = rien à
 * imposer ; sinon seul un objet dont la marque vaut `false` (ou est absente, hors article « à
 * relire ») n'impose rien.
 */
export function marqueRelectureObligatoire(sortie: unknown): boolean {
  if (typeof sortie !== "object" || sortie === null || !("chaine" in sortie)) return false;
  const chaine = (sortie as { chaine?: unknown }).chaine;
  if (typeof chaine !== "object" || chaine === null || Array.isArray(chaine)) return true;
  const { issue, relectureObligatoire } = chaine as {
    issue?: unknown;
    relectureObligatoire?: unknown;
  };
  if (relectureObligatoire === false) return false;
  return issue === "a_relire" || relectureObligatoire !== undefined;
}
