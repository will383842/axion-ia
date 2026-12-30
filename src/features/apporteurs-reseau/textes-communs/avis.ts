/**
 * Garde contre l'incitation d'avis (P1-20) : un avis se demande sans contrepartie, sans note attendue.
 * Les liens d'avis donnés aux clients viennent d'une seule source, `@/content/marque/google` (P3-13).
 */
const FORMULES: ReadonlyArray<{ libelle: string; motif: RegExp }> = [
  { libelle: "5 étoiles", motif: /\b(?:5|cinq)\s*etoiles?\b/ },
  { libelle: "en échange d'un avis", motif: /\ben echange d[' ](?:un|votre|son) avis\b/ },
  { libelle: "contre un avis", motif: /\bcontre (?:un|votre|son) avis\b/ },
  {
    libelle: "avis récompensé",
    motif:
      /\b(?:laissez|deposez|donnez|publiez)(?:-nous)? (?:un|votre) avis\b[^.!?]*\b(?:offert|cadeau|remise|reduction|gagnez|recompense|bon d'achat)/,
  },
  {
    libelle: "avis positif récompensé",
    motif: /\bavis positif\b[^.!?]*\b(?:offert|cadeau|remise|reduction|recompense|prime)/,
  },
];

/** Minuscules, sans accent, apostrophe droite, espaces simples. */
function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, " ");
}

/** Les formules d'incitation trouvées dans un texte (liste vide : rien à reprocher). */
export function trouverIncitationAvis(texte: string): string[] {
  const t = normaliser(texte);
  return FORMULES.filter((f) => f.motif.test(t)).map((f) => f.libelle);
}
