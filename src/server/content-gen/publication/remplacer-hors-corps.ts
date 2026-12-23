/**
 * SLOG-8 — remplacer UN passage dans un champ hors du corps (point clé, FAQ, citation).
 *
 * Fonctions pures. La valeur est un texte ou le Json de la FAQ (tableau, ou objet enveloppé) :
 * la structure est gardée, et le remplacement n'a lieu que si le passage apparaît exactement
 * une fois. Les apostrophes droites et courbes sont traitées comme égales.
 */

export type ResultatRemplacement =
  | { readonly ok: true; readonly valeur: unknown }
  | { readonly ok: false; readonly occurrences: number };

// Mêmes clés, dans le même ordre, que `parseFaqItems` (shared/faq-items.ts) : on ne touche
// qu'aux textes réellement lus par la page, jamais au plan ou au journal d'une enveloppe.
const ENVELOPPES = ["faq", "items", "faqs", "questions", "faqItems", "mainEntity"];
const CLES_QUESTION = ["question", "q", "Q", "name", "titre", "title"];
const CLES_REPONSE = ["answer", "a", "A", "reponse", "réponse", "text", "contenu", "content"];

interface Texte {
  readonly porteur: Record<string, unknown>;
  readonly cle: string;
  readonly texte: string;
}

function objet(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function premier(o: Record<string, unknown>, cles: ReadonlyArray<string>): Texte | null {
  for (const cle of cles) {
    const v = o[cle];
    if (typeof v === "string" && v.trim().length > 0) return { porteur: o, cle, texte: v };
  }
  return null;
}

/** Questions et réponses de la FAQ, avec l'objet qui les porte. */
function champsFaq(racine: unknown): Texte[] {
  let liste = racine;
  const enveloppe = objet(racine);
  if (enveloppe) {
    const cle = ENVELOPPES.find((c) => Array.isArray(enveloppe[c]));
    if (cle) liste = enveloppe[cle];
  }
  if (!Array.isArray(liste)) return [];
  const textes: Texte[] = [];
  for (const entree of liste) {
    const o = objet(entree);
    if (!o) continue;
    const question = premier(o, CLES_QUESTION);
    const acceptee = objet(o.acceptedAnswer);
    const reponse =
      premier(o, CLES_REPONSE) ?? (acceptee ? premier(acceptee, ["text", "answer"]) : null);
    if (question) textes.push(question);
    if (reponse) textes.push(reponse);
  }
  return textes;
}

/** Textes bruts de la FAQ, à afficher pour le copier-coller. */
export function textesFaq(faqJson: unknown): string[] {
  return champsFaq(faqJson).map((t) => t.texte);
}

// Remplacement caractère pour caractère : les positions restent celles du texte d'origine.
const droites = (s: string): string => s.replace(/[’‘]/g, "'");

function positions(texte: string, passage: string): number[] {
  const t = droites(texte);
  const p = droites(passage);
  const trouvees: number[] = [];
  if (!p) return trouvees;
  for (let i = t.indexOf(p); i !== -1; i = t.indexOf(p, i + 1)) trouvees.push(i);
  return trouvees;
}

const remplacerA = (texte: string, i: number, avant: string, apres: string): string =>
  texte.slice(0, i) + apres + texte.slice(i + avant.length);

/** Nombre d'occurrences du passage dans un texte ou dans la FAQ (apostrophes égales). */
export function compterOccurrences(valeur: unknown, passage: string): number {
  if (typeof valeur === "string") return positions(valeur, passage).length;
  return champsFaq(valeur).reduce((n, c) => n + positions(c.texte, passage).length, 0);
}

/**
 * Vrai si le passage actuel reste quelque part hors du nouveau passage : quand `apres`
 * contient `avant`, les occurrences recouvertes par `apres` ne comptent pas.
 */
export function resteAncienPassage(valeur: unknown, avant: string, apres: string): boolean {
  return (
    compterOccurrences(valeur, avant) >
    compterOccurrences(valeur, apres) * compterOccurrences(apres, avant)
  );
}

export function remplacerPassage(
  valeur: unknown,
  avant: string,
  apres: string,
): ResultatRemplacement {
  if (typeof valeur === "string") {
    const [i, ...autres] = positions(valeur, avant);
    if (i === undefined || autres.length > 0) {
      return { ok: false, occurrences: i === undefined ? 0 : autres.length + 1 };
    }
    return { ok: true, valeur: remplacerA(valeur, i, avant, apres) };
  }
  const copie: unknown = structuredClone(valeur);
  const trouvees = champsFaq(copie).flatMap((champ) =>
    positions(champ.texte, avant).map((i) => ({ champ, i })),
  );
  const [une] = trouvees;
  if (!une || trouvees.length > 1) return { ok: false, occurrences: trouvees.length };
  une.champ.porteur[une.champ.cle] = remplacerA(une.champ.texte, une.i, avant, apres);
  return { ok: true, valeur: copie };
}

// Les fiches filles sont stockées après DOMPurify : « & » y est « &amp; » et l'espace
// insécable « &nbsp; ». La comparaison se fait sur le texte décodé.
const ENTITE = /&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos|nbsp));/gi;
const NOMMEES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

/** Texte décodé, et pour chaque caractère décodé sa position dans le texte d'origine. */
function decoderAvecPositions(texte: string): { decode: string; origine: number[] } {
  let decode = "";
  const origine: number[] = [];
  let fin = 0;
  const copier = (jusque: number): void => {
    for (let i = fin; i < jusque; i++) {
      decode += texte[i];
      origine.push(i);
    }
  };
  for (const m of texte.matchAll(ENTITE)) {
    const [entite, hexa, decimal, nom] = m;
    const code = hexa ? parseInt(hexa, 16) : Number(decimal);
    if (!nom && code > 0x10ffff) continue;
    const car = nom ? NOMMEES[nom.toLowerCase()]! : String.fromCodePoint(code);
    copier(m.index);
    decode += car;
    for (let i = 0; i < car.length; i++) origine.push(m.index);
    fin = m.index + entite.length;
  }
  copier(texte.length);
  origine.push(texte.length);
  return { decode, origine };
}

export const decoderTexte = (texte: string): string => decoderAvecPositions(texte).decode;

const encoderTexte = (texte: string): string =>
  texte
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\u00a0", "&nbsp;");

/**
 * Remplace le passage dans une colonne de fiche fille, s'il y apparaît exactement une fois
 * une fois les entités décodées ; `null` sinon. Le reste du texte stocké n'est pas réécrit.
 * `html` : colonne affichée en HTML, le nouveau passage y est toujours encodé. Sinon il ne
 * l'est que si le texte stocké porte déjà des entités.
 */
export function remplacerDansEncode(
  texte: string,
  avant: string,
  apres: string,
  html: boolean,
): string | null {
  const { decode, origine } = decoderAvecPositions(texte);
  const passage = decoderTexte(avant);
  const [i, ...autres] = positions(decode, passage);
  if (i === undefined || autres.length > 0) return null;
  const nouveau = decoderTexte(apres);
  return (
    texte.slice(0, origine[i]) +
    (html || decode !== texte ? encoderTexte(nouveau) : nouveau) +
    texte.slice(origine[i + passage.length])
  );
}
