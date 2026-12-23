/**
 * Extrait d'une fiche de connaissance, prêt à l'affichage. Fonction PURE.
 *
 * L'import coupe les extraits à 300 caractères, souvent au milieu d'un mot et sans points de suspension. Dans une liste,
 * on les ramène à une longueur lisible, coupée après un mot entier et suivie de « … ». On raccourcit, on n'ajoute aucun mot.
 */

/** Longueur maximale d'un extrait affiché, points de suspension compris. Sous les 300 caractères de l'import. */
export const EXTRAIT_AFFICHABLE_MAX = 200;

const COUPE = /\s*(?:…|\.{3,})\s*$/;
/** Dernière espace et ce qui la suit. L'espace insécable ne sépare pas : « 47 % » reste d'un bloc. */
const DERNIER_MOT = /[^\S\u00a0\u202f]+\S*(?:[\u00a0\u202f]\S*)*$/u;
/** Ponctuation, tirets et ouvrantes laissés juste avant « … ». */
const FINALE = /[\s,;:.·–—([«-]+$/u;
/** Nombre séparé de ce qu'il compte (« ajouter 2 » pour « 2 600 milliards ») : il tromperait. Une année reste. */
const NOMBRE_SUSPENDU = /\s(?!(?:19|20)\d{2}$)\d[\d.,]*$/u;

/** Ouvrantes surveillées, avec leur fermante. */
const PAIRES = [
  ["(", ")"],
  ["«", "»"],
] as const;
/** Texte minimal à garder avant une ouvrante restée seule. En dessous, on laisse le texte tel que coupé. */
const AVANT_OUVRANTE_MIN = 30;

/** Retire ce qui ne peut pas précéder « … ». */
function nettoyerFin(texte: string): string {
  let r = texte;
  for (let precedent = ""; precedent !== r;) {
    precedent = r;
    r = r.replace(FINALE, "").replace(NOMBRE_SUSPENDU, "");
  }
  return r;
}

/** Positions des ouvrantes restées sans fermante, dans l'ordre du texte. */
function ouvrantesSeules(texte: string): number[] {
  return PAIRES.flatMap(([ouvrante, fermante]) => {
    const seules: number[] = [];
    for (let i = 0; i < texte.length; i++) {
      if (texte[i] === ouvrante) seules.push(i);
      else if (texte[i] === fermante) seules.pop();
    }
    return seules;
  }).sort((a, b) => a - b);
}

/** Arrête le texte juste avant une parenthèse ou un guillemet que la coupe a laissé ouvert, s'il reste assez de texte. */
function sansOuvranteSeule(texte: string): string {
  for (const position of ouvrantesSeules(texte)) {
    const avant = nettoyerFin(texte.slice(0, position));
    if (avant.length >= AVANT_OUVRANTE_MIN) return avant;
  }
  return texte;
}

/**
 * Extrait à afficher. Un extrait court est rendu tel quel, même s'il finit par « … » : l'import n'en ajoute jamais, ces
 * points viennent donc de l'auteur. Trop long, il s'arrête après le dernier mot entier. Sans aucune espace, il n'y a pas
 * de fin de mot : il est coupé à la longueur maximale.
 */
export function extraitAffichable(extrait: string): string {
  const propre = extrait.trim();
  if (propre.length <= EXTRAIT_AFFICHABLE_MAX) return extrait;

  const base = propre.replace(COUPE, "");
  // Seuls les points de suspension de l'auteur dépassaient : aucun mot n'est à retirer.
  if (base.length < EXTRAIT_AFFICHABLE_MAX) return `${base}…`;
  // « … » prend une place : le dernier caractère du morceau sert de témoin. Si c'est une espace, le mot qui précède est
  // entier et reste ; sinon ce mot est retiré.
  const morceau = base.slice(0, EXTRAIT_AFFICHABLE_MAX);
  const entier = nettoyerFin(morceau.replace(DERNIER_MOT, ""));
  if (entier && DERNIER_MOT.test(morceau)) return `${sansOuvranteSeule(entier)}…`;
  return `${Array.from(base)
    .slice(0, EXTRAIT_AFFICHABLE_MAX - 1)
    .join("")}…`;
}
