/**
 * Grenoble est le siège d'Axion-IA.com (décision de Will) : citable, jamais cachée ni présentée comme
 * seule zone d'action. Un texte qui la nomme dit aussi « partout en France ».
 */
export const GRENOBLE_SANS_FRANCE =
  /^(?![\s\S]*(?:partout\s+en\s+France|toute\s+la\s+France))[\s\S]*grenobl/i;

export function grenobleSeule(texte: string): boolean {
  return GRENOBLE_SANS_FRANCE.test(texte);
}
