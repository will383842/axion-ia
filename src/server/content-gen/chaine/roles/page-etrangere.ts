/**
 * Page lue en anglais : la question française du modèle ne peut pas y figurer mot pour mot. Elle est
 * admise comme traduction si elle n'ajoute ni nombre, ni nom propre, ni obligation. Module PUR.
 */

const mots = (t: string) => t.toLowerCase().match(/\p{L}+/gu) ?? [];

const PETITS_FR: ReadonlySet<string> = new Set(
  "le la les de des du un une et est que qui pour dans avec sur pas vous nous votre au aux ce cette sont ne plus par il elle".split(
    " ",
  ),
);
const PETITS_EN: ReadonlySet<string> = new Set(
  "the of and to is are that for with you your this be it not by from can what how which when".split(
    " ",
  ),
);
const MOTS_MIN = 60;

/** Prudent : au moindre doute, la page est tenue pour française. */
export function estPageEnAnglais(texte: string): boolean {
  const lus = mots(texte);
  if (lus.length < MOTS_MIN) return false;
  const anglais = lus.filter((m) => PETITS_EN.has(m)).length;
  const francais = lus.filter((m) => PETITS_FR.has(m)).length;
  return anglais >= lus.length * 0.15 && anglais > francais * 4;
}

/** Premiers mots de phrase courants : leur majuscule n'en fait pas un nom propre. */
const OUVERTURES: ReadonlySet<string> = new Set(
  (
    "comment pourquoi quand combien où que qu qui quoi quel quelle quels quelles lequel laquelle est " +
    "faut peut doit un une le la les l des de du à en dans pour avec sans y existe suffit vaut a ont " +
    "sont ce cette ces chaque tous toutes tout toute si ne n depuis après avant selon entre sur son " +
    "sa ses votre vos mon doivent peuvent faudra quelqu"
  ).split(" "),
);
const EQUIVALENTS: Readonly<Record<string, ReadonlyArray<string>>> = {
  ia: ["ai"],
  pme: ["sme", "smes"],
};
/** Mot d'obligation de la question → ce que la page anglaise doit porter. */
const OBLIGATIONS: ReadonlyArray<readonly [RegExp, RegExp]> = [
  [/(?<!\p{L})lois?(?!\p{L})/iu, /\b(?:laws?|act|legislation|regulations?|legal|legally)\b/i],
  [/(?<!\p{L})obligatoires?(?!\p{L})/iu, /\b(?:mandatory|required|compulsory|obligatory|must)\b/i],
  [/(?<!\p{L})sanctions?(?!\p{L})/iu, /\b(?:sanctions?|penalty|penalties|fines?)\b/i],
  [/(?<!\p{L})amendes?(?!\p{L})/iu, /\b(?:fines?|penalty|penalties)\b/i],
  [/(?<!\p{L})interdit\p{L}*/iu, /\b(?:prohibit(?:ed|s)?|forbidden|banned|illegal|not allowed)\b/i],
];

const nombres = (t: string) =>
  t.replace(/(?<=\d)[\s,.\u00a0\u202f](?=\d{3}(?!\d))/g, "").match(/\d+/g) ?? [];

/** Sigles (partout) et majuscules hors ouverture de phrase. */
function nomsPropres(question: string): string[] {
  return (question.match(/\p{L}+/gu) ?? []).filter(
    (m, i) =>
      /^\p{Lu}/u.test(m) &&
      (i > 0 || /\p{Lu}/u.test(m.slice(1)) || !OUVERTURES.has(m.toLowerCase())),
  );
}

export function traductionFidele(question: string, page: string): boolean {
  const chiffres = new Set(nombres(page));
  const presents = new Set(mots(page));
  return (
    nombres(question).every((n) => chiffres.has(n)) &&
    nomsPropres(question).every((nom) => {
      const n = nom.toLowerCase();
      return [n, ...(EQUIVALENTS[n] ?? [])].some((v) => presents.has(v));
    }) &&
    OBLIGATIONS.every(([fr, en]) => !fr.test(question) || en.test(page))
  );
}
