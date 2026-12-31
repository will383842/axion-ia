// Corps d'une brève : un « En bref » (paragraphe ou petit titre) immédiatement suivi d'une liste devient un
// encart (classe `.ac-bref` de la feuille de la famille). Aucun mot changé ; sans ce motif, HTML rendu tel quel.

const INTITULE =
  /<(p|h[2-6])\b[^>]*>\s*(?:<(?:strong|b)>\s*)?(En bref(?:(?:\s|&nbsp;)*:)?)\s*(?:<\/(?:strong|b)>\s*)?<\/\1>\s*(?=<ul\b)/i;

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

export function encadrerEnBref(html: string): string {
  const m = INTITULE.exec(html);
  if (!m) return html;
  const debutListe = m.index + m[0].length;
  const fin = finDeListe(html, debutListe);
  if (fin < 0) return html;
  // Un paragraphe devient l'intitulé de l'encart ; un titre reste un titre (ancre du sommaire).
  const intitule = m[1]?.toLowerCase() === "p" ? `<b>${m[2]}</b>` : m[0].trim();
  return `${html.slice(0, m.index)}<div class="ac-bref">${intitule}${html.slice(debutListe, fin)}</div>${html.slice(fin)}`;
}
