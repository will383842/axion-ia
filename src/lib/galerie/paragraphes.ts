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

/** Longueur du texte posé sous le titre : un résumé de deux phrases courtes y tient entier. */
export const MOTS_EN_TETE = 34;

/**
 * Phrase qui ne se comprend qu'à la suite de la précédente : pronom sujet (« Il… », « Elle… »), pronom complément
 * (« Axion-IA.com le met en place », « Vous le contrôlez »), possessif (« Sa mise en place… »), « Devant lui… ».
 */
const DEPENDANTE = new RegExp(
  [
    "^(?:Ils?|Elles?|On|Cela|Ceci|Celui|Celle|Celles|Ceux|C['’]est|Ce (?:n['’]est|sont|qui|que)|Son|Sa|Ses|Leurs?)(?![\\p{L}-])",
    "^(?:Axion-IA(?:\\.com)?|Vous|Nous) (?:(?:ne )?(?:les?|la|lui|leur|en|y) |l['’])",
    "^(?:[\\p{L}'’-]+ ){1,3}(?:lui|elles?|eux)(?![\\p{L}-])",
  ].join("|"),
  "u",
);

export const estDependante = (phrase: string): boolean => DEPENDANTE.test(phrase);

/**
 * Texte posé sous le titre (`tete`) et ce qui reste à lire plus bas (`suite`), sans qu'aucune suite ne commence par un
 * pronom orphelin. Un résumé court reste entier : sa deuxième phrase dépend presque toujours de la première. Sinon, la
 * première phrase, avec celles qui en dépendent. Si l'ensemble devient trop long, la légende ouvre la page et le texte
 * reste entier plus bas. Aucun mot n'est changé.
 */
export function chapeau(texte: string, legende?: string | null): { tete: string; suite: string } {
  const net = texte.trim();
  if (mots(net) <= MOTS_EN_TETE) return { tete: net, suite: "" };
  const liste = phrases(net);
  // Coupe dans le texte d'origine : ses retours à la ligne restent.
  const fin = (k: number) => liste.slice(0, k).reduce((p, x) => net.indexOf(x, p) + x.length, 0);
  let n = 1;
  while (n < liste.length && estDependante(liste[n]!)) n++;
  const tete = net.slice(0, fin(n));
  if (n > 1 && mots(tete) > MOTS_EN_TETE && legende?.trim())
    return { tete: legende.trim(), suite: net };
  return { tete, suite: net.slice(fin(n)).trim() };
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
