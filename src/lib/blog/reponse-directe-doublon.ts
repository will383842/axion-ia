/**
 * Doublon de la réponse directe : `garantirReponseSousH1` recopie `directAnswer` en premier
 * `<p>` du corps ; la page l'affichait aussi dans `AnswerCard`. Fonctions pures.
 */

function normaliser(texte: string): string {
  return texte
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Premier `<p>` du HTML, balises retirées, espaces normalisés, casse ignorée ; "" si aucun. */
export function premierParagrapheNormalise(html: string | null | undefined): string {
  if (!html) return "";
  const m = /<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/i.exec(html);
  return m ? normaliser(m[1] ?? "") : "";
}

/**
 * Vrai quand le premier paragraphe du corps est la réponse directe : la carte « Réponse
 * rapide » doit alors être masquée. Corps vide ou réponse absente : faux (comportement d'avant).
 */
export function reponseDejaDansCorps(
  corpsHtml: string | null | undefined,
  ...reponses: Array<string | null | undefined>
): boolean {
  const premier = premierParagrapheNormalise(corpsHtml);
  if (!premier) return false;
  return reponses.some((r) => !!r && normaliser(r) === premier);
}
