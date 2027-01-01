/** Une question de FAQ se comprend-elle SEULE, hors de la page où elle a été lue ? Module PUR. */

const DEBUT_DE_REPRISE = /^[«"“(\s]*(?:et|mais|cela|ceci)(?![\p{L}-])/u;
const INVERSION = /\p{L}-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles|ce)(?![\p{L}])/u;
const SUJET_PRONOM = /(\p{L}+)-(?:t-)?(ils|elles|il|elle)(?![\p{L}])/u;
const INTERROGATIF =
  /(?<![\p{L}])(?:qui|que|qu|quoi|quels?|quelles?|comment|pourquoi|quand|où|combien|lequel|laquelle|lesquels|lesquelles|auquel|duquel|auxquels|desquels|auxquelles|desquelles)(?![\p{L}])/u;

/** Tournures impersonnelles : ce « il » ne renvoie à personne. */
const IMPERSONNELLES: ReadonlyArray<RegExp> = [
  /(?<![\p{L}])(?:faut|faudra|faudrait|fallait|suffit|suffira|suffirait|existe|existera|convient|agit)-(?:t-)?il(?![\p{L}])/u,
  /(?<![\p{L}])y (?:a|aura|avait|aurait)-t-il(?![\p{L}])/u,
  /(?<![\p{L}])(?:peut|doit|pourrait|devrait)-il y avoir/u,
  /(?<![\p{L}])en est-il(?![\p{L}])/u,
  /(?<![\p{L}])vaut-il mieux(?![\p{L}])/u,
  /(?<![\p{L}])(?:est|serait|sera)-(?:t-)?il (?:\p{L}+ )?(?:possible|impossible)(?![\p{L}])/u,
  /(?<![\p{L}])(?:est|serait|sera)-(?:t-)?il (?:\p{L}+ )?(?:nécessaire|obligatoire|utile|préférable|conseillé|recommandé|interdit|permis|prévu|vrai|risqué|prudent|pertinent|rentable|indispensable|judicieux|légal) (?:de |d'|que |qu')/u,
];

/** Mots qui, avant le verbe, ne peuvent pas être l'antécédent du pronom. */
const SANS_NOM: ReadonlySet<string> = new Set(
  (
    "comment pourquoi quand où combien que qu qui quoi quel quelle quels quelles à a de d en ne n " +
    "se s y le la les l leur lui me m te t nous vous est ce alors donc aussi encore vraiment " +
    "pour dans avec par sur sous sans depuis jusqu au aux des du un une si temps fois"
  ).split(" "),
);

/** Formes courantes d'être, avoir, faire, pouvoir, devoir, falloir, aller, valoir : toujours un verbe. */
const VERBES_COURANTS: ReadonlySet<string> = new Set(
  (
    "est sont es suis sommes êtes sera seront serait seraient était étaient a ont as avons avez " +
    "aura auront aurait avait fait font peut peuvent peux pouvez pourra pourrait doit doivent dois " +
    "devez devra devrait faut faudra faudrait va vont vaut"
  ).split(" "),
);
/** Après l'un d'eux vient un nom ou un adjectif, jamais un verbe. */
const DETERMINANTS: ReadonlySet<string> = new Set(
  (
    "quel quels quelle quelles un une des du au aux ce cet cette ces mon ma mes ton ta tes son sa " +
    "ses notre nos votre vos leurs chaque quelques plusieurs"
  ).split(" "),
);
const MOTS_OUTILS: ReadonlySet<string> = new Set(
  (
    "qui que qu quoi comment pourquoi quand où combien lequel laquelle lesquels lesquelles auquel " +
    "duquel de d à en dans pour par sur sous avec sans chez entre vers contre selon depuis et ou " +
    "le la les l y ne n se s plus moins très trop aussi déjà"
  ).split(" "),
);
const INFINITIF = /(?:er|ir|re)$/;

/** Un verbe conjugué ou un infinitif est-il possible ? Sans dictionnaire : dans le doute, oui. */
function peutPorterUnVerbe(question: string): boolean {
  // Tout en majuscules : chaque mot passerait pour un sigle, on ne juge pas.
  if (!/\p{Ll}/u.test(question)) return true;
  const mots = question.match(/[\p{L}\p{N}]+/gu) ?? [];
  const sigles = new Set(
    (question.match(/(?<!\p{L})\p{Lu}{2,}(?!\p{L})/gu) ?? []).map((m) => m.toLowerCase()),
  );
  let avant = "";
  return mots.some((brut) => {
    const mot = brut.toLowerCase();
    const precedent = avant;
    avant = mot;
    if (VERBES_COURANTS.has(mot)) return true;
    if (DETERMINANTS.has(mot) || MOTS_OUTILS.has(mot)) return false;
    if (sigles.has(brut.toLowerCase()) || /^\p{N}+$/u.test(mot)) return false;
    if (DETERMINANTS.has(precedent)) return false;
    // « de problème » : après « de », « d » ou « à », seul un infinitif est un verbe.
    return !["de", "d", "à"].includes(precedent) || INFINITIF.test(mot);
  });
}

export function estAutonome(question: string): boolean {
  const q = question.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ").trim();
  if (DEBUT_DE_REPRISE.test(q)) return false;
  // Ni mot interrogatif, ni inversion (« est-ce » en est une) : une affirmation avec un « ? ».
  if (!INTERROGATIF.test(q) && !INVERSION.test(q)) return false;
  if (!INVERSION.test(q) && !peutPorterUnVerbe(question.replace(/’/g, "'"))) return false;
  const pronom = SUJET_PRONOM.exec(q);
  if (pronom === null || IMPERSONNELLES.some((r) => r.test(q))) return true;
  // Inversion complexe (« Une réclamation est-elle… ») : un nom précède le verbe.
  return (q.slice(0, pronom.index).match(/\p{L}+/gu) ?? []).some((m) => !SANS_NOM.has(m));
}
