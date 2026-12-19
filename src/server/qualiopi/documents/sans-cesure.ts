/**
 * Césure des pièces PDF — locale, jamais globale.
 *
 * react-pdf coupe par défaut les mots longs en fin de ligne avec un tiret
 * (« interven-tions »). Pour un devis ou une facture, un mot coupé se lit mal et
 * se recopie mal. `hyphenationCallback` est passé sur les `<Text>` de la pièce ;
 * `Font.registerHyphenationCallback` est INTERDIT : il est global et changerait
 * le rendu de tous les autres documents.
 */
export const sansCesure = (mot: string): string[] => [mot];

/** Caractères invisibles qui provoquent des césures ou des vides : U+00AD, U+200B, U+FEFF. */
const INVISIBLES = /[\u00AD\u200B\uFEFF]/g;

/** Retire les caractères invisibles d'un texte saisi ; garde les sauts de ligne voulus. */
export function sansCaracteresInvisibles(texte: string): string {
  return texte.replace(INVISIBLES, "");
}
