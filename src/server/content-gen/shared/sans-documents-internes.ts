/**
 * Retire du texte public les parenthèses qui citent un document interne d'Axion-IA que le
 * lecteur ne peut pas ouvrir, par exemple « (source : Axion-IA, Méthodologie implémentations 2026) ».
 *
 * Fonction pure, côté serveur uniquement (aucun octet de JS navigateur).
 *
 * Motif strict : une parenthèse SANS autre parenthèse ni balise, qui commence par
 * « Axion-IA » (précédé ou non de « source : »), puis un séparateur, puis un nom de document
 * qui se termine par une année ou un numéro de version. Seuls les nœuds de texte sont touchés :
 * jamais une balise ni un attribut, jamais le texte d'un lien, jamais une phrase entière.
 */

const DOCUMENT_INTERNE_RE =
  /[ \t]*\((?:[Ss]ources?\s*:?\s*)?Axion-IA\s*[,;:—–-]\s*[^()<>]{3,120}?(?:\b(?:19|20)\d{2}|\bv\d+(?:\.\d+)*)\s*\)/g;

const BALISE_RE = /(<[^>]*>)/;

export function sansDocumentsInternes(html: string): string {
  if (!html || !html.includes("Axion-IA")) return html;
  let dansLien = 0;
  return html
    .split(BALISE_RE)
    .map((morceau) => {
      if (morceau.startsWith("<")) {
        if (/^<a\b/i.test(morceau)) dansLien += 1;
        else if (/^<\/a\s*>/i.test(morceau)) dansLien = Math.max(0, dansLien - 1);
        return morceau;
      }
      return dansLien > 0 ? morceau : morceau.replace(DOCUMENT_INTERNE_RE, "");
    })
    .join("");
}
