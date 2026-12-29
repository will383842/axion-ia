/** Initiales d'une personne ou d'une entreprise : premier et dernier mot, sans les articles. */
const ARTICLES = /^(du|de|des|la|le|les|et|en)$/i;

export function initiales(nom: string): string {
  const mots = nom.split(/\s+/).filter((m) => m !== "" && !ARTICLES.test(m));
  const premier = mots[0]?.[0] ?? "";
  const dernier = mots.length > 1 ? (mots[mots.length - 1]?.[0] ?? "") : "";
  return (premier + dernier).toLocaleUpperCase("fr-FR");
}
