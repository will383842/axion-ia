/**
 * Coupe une description de fiche (un seul bloc en base) en paragraphes courts, à l'AFFICHAGE seulement.
 * Aucun mot n'est ajouté, retiré ni déplacé : les paragraphes mis bout à bout redonnent le texte.
 * Charte V1 : 40 mots au plus par paragraphe (une phrase plus longue reste entière).
 */
export const MOTS_PAR_PARAGRAPHE = 40;

/** Abréviations dont le point ne finit pas une phrase (« M. Dupont », « ex. Paris »). */
const ABREVIATION = /(?:^|[\s(«])(?:M|MM|Mme|Mlle|Dr|Me|St|Ste|ex|env|cf|p|n|[A-ZÀ-Ý])\.$/u;
const FIN_DE_PHRASE = /[.!?…](?:\s?[»"”)])*\s+(?=[«"“(]?\s?[A-ZÀ-Ý0-9])/gu;

const mots = (texte: string) => texte.split(/\s+/).filter(Boolean).length;

/** Phrases d'un texte, dans l'ordre. « Axion-IA.com » n'est jamais coupé (pas d'espace après le point). */
export function phrases(texte: string): string[] {
  const net = texte.trim();
  const liste: string[] = [];
  let debut = 0;
  for (const m of net.matchAll(FIN_DE_PHRASE)) {
    const fin = m.index + m[0].length;
    const morceau = net.slice(debut, fin).trim();
    if (ABREVIATION.test(morceau)) continue;
    liste.push(morceau);
    debut = fin;
  }
  const reste = net.slice(debut).trim();
  if (reste) liste.push(reste);
  return liste;
}

/** Paragraphes de 40 mots au plus. Les retours à la ligne déjà présents en base sont respectés. */
export function enParagraphes(texte: string | null | undefined): string[] {
  if (!texte?.trim()) return [];
  const sortie: string[] = [];
  for (const bloc of texte.split(/\n+/)) {
    let courant = "";
    for (const phrase of phrases(bloc)) {
      const suite = courant ? `${courant} ${phrase}` : phrase;
      if (courant && mots(suite) > MOTS_PAR_PARAGRAPHE) {
        sortie.push(courant);
        courant = phrase;
      } else {
        courant = suite;
      }
    }
    if (courant) sortie.push(courant);
  }
  return sortie;
}
