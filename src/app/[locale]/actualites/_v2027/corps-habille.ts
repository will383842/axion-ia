// Habillage du corps d'une actualité ou d'un guide. Fonctions pures : le texte n'est jamais réécrit,
// il est seulement déplacé (« En bref »), entouré (sections clés) ou découpé entre les titres.

const INTITULE_BREF = String.raw`<(p|h[2-6])\b[^>]*>\s*(?:<(?:strong|b)>\s*)?En bref(?:(?:\s|&nbsp;)*:)?\s*(?:<\/(?:strong|b)>\s*)?<\/\1>`;
/** Encadré sans encadré imbriqué. */
const ASIDE = /<aside\b([^>]*)>((?:(?!<aside\b)[\s\S])*?)<\/aside>/gi;
const LIBELLE = /^\s*<p\b[^>]*\bcallout-label\b[^>]*>[\s\S]*?<\/p>/i;

/** Fin (exclue) de la liste ouverte à `debut`, listes imbriquées comprises ; -1 si elle n'est pas fermée. */
function finDeListe(html: string, debut: number): number {
  const balises = /<(\/?)ul\b[^>]*>/gi;
  balises.lastIndex = debut;
  let profondeur = 0;
  for (let m = balises.exec(html); m; m = balises.exec(html)) {
    profondeur += m[1] ? -1 : 1;
    if (profondeur === 0) return balises.lastIndex;
  }
  return -1;
}

const retirer = (html: string, de: number, a: number): string => html.slice(0, de) + html.slice(a);

/**
 * Sort le premier « En bref » du corps : encadré des actualités récentes (`aside … ax-bref`), sinon
 * paragraphe ou petit titre « En bref » suivi d'une liste. `bloc` : son contenu, sans l'intitulé ;
 * `null` : rien trouvé, le HTML est rendu tel quel.
 */
export function extraireEnBref(html: string): { bloc: string | null; html: string } {
  for (const m of html.matchAll(ASIDE)) {
    const interieur = m[2] ?? "";
    const titre = new RegExp(`^\\s*${INTITULE_BREF}`, "i").exec(interieur);
    const bloc = titre
      ? interieur.slice(titre[0].length)
      : /\bax-bref\b/.test(m[1] ?? "")
        ? interieur.replace(LIBELLE, "")
        : null;
    if (bloc === null || bloc.trim() === "") continue;
    return { bloc: bloc.trim(), html: retirer(html, m.index, m.index + m[0].length) };
  }
  const m = new RegExp(`${INTITULE_BREF}\\s*(?=<ul\\b)`, "i").exec(html);
  if (!m) return { bloc: null, html };
  const debut = m.index + m[0].length;
  const fin = finDeListe(html, debut);
  if (fin < 0) return { bloc: null, html };
  return { bloc: html.slice(debut, fin), html: retirer(html, m.index, fin) };
}
