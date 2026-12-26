/**
 * C44 : une affirmation « a_nuancer » peut-elle n'être qu'un AVERTISSEMENT ? Code pur, jamais le
 * modèle. Non, sauf si la phrase entière de l'article qui la porte, retrouvée une seule fois, ne
 * contient rien de risqué. Au moindre doute : non (la ligne reste bloquante).
 */
import { nombresDe } from "./nombres";
import { normaliserTitre } from "./structure-hn";

/** Code des avertissements (classé FORME dans `fond-forme.ts`). */
export const CODE_A_NUANCER = "affirmation_a_nuancer";

const mots = (...alternatives: string[]) =>
  new RegExp(`(?<![\\p{L}])(?:${alternatives.join("|")})(?![\\p{L}])`, "iu");

const EXCLUSIONS: ReadonlyArray<RegExp> = [
  // Chiffre, nombre en lettres, pourcentage, proportion.
  /\p{N}|%|€|\$|£/u,
  mots(
    "zéro|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize",
    "vingt\\p{L}*|trente|quarante|cinquante|soixante|cents?|centaines?|mille|milliers?|millions?|milliards?",
    "dizaines?|douzaines?|quinzaines?|vingtaines?|moiti[ée]|tiers|quarts?|doubl\\p{L}*|tripl\\p{L}*|quadrupl\\p{L}*",
    "pourcentages?|pour cents?|majorit[ée]|minorit[ée]|plupart|fois|premi[eè]re?s?|seconde?s?|deuxi[eè]me|troisi[eè]me",
  ),
  // Date, mois, année, durée.
  mots(
    "janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre",
    "lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|dates?|ans?|ann[ée]es?|annuel\\p{L}*|mois|mensuel\\p{L}*",
    "semaines?|hebdomadaires?|jours?|journ[ée]es?|quotidien\\p{L}*|heures?|minutes?|trimestr\\p{L}*|semestr\\p{L}*",
    "si[eè]cles?|d[ée]cennies?|dur[ée]es?|d[ée]lais?|[ée]ch[ée]ances?|depuis|aujourd|hier|demain|bient[ôo]t|r[ée]cemment|d[ée]sormais|dor[ée]navant",
  ),
  // Prix, montant.
  mots(
    "euros?|prix|tarifs?|co[ûu]t\\p{L}*|montants?|gratuit\\p{L}*|payant\\p{L}*|paie\\p{L}*|pay[ée]\\p{L}*",
    "budgets?|devis|frais|honoraires|somme|cher|ch[eè]res?|factur[ée]\\p{L}*",
  ),
  // Loi, règle, obligation.
  mots(
    "dois|doit|doivent|devez|devons|devra\\p{L}*|devrai\\p{L}*|devraient|faut|faudra\\p{L}*|obligat\\p{L}*|oblig\\p{L}*",
    "interdi\\p{L}*|l[ée]gal\\p{L}*|ill[ée]gal\\p{L}*|lois?|codes?|articles?|r[èeé]gl\\p{L}*|normes?|normatif\\p{L}*|droits?",
    "engag\\p{L}*|contrat\\p{L}*|sign[ée]\\p{L}*|signer|signature\\p{L}*|sanction\\p{L}*|amendes?|peines?|conform\\p{L}*",
    "d[ée]crets?|directives?|ordonnances?|juridi\\p{L}*|justice|tribunal|tribunaux|infraction\\p{L}*|fraude\\p{L}*",
    "responsabilit\\p{L}*|autoris\\p{L}*|exig\\p{L}*|impos\\p{L}*|tenue?s? de|permis",
  ),
  // Organismes (les noms avec majuscule et les sigles sont pris par la règle des majuscules), attribution.
  mots(
    "urssaf|cnil|insee|bpifrance|opco|france travail|chambres? de|gouvernement|minist[eè]re\\p{L}*|pr[ée]fecture",
    "europ[ée]\\p{L}*|observatoires?|instituts?|selon|d['’]après|études?|enqu[êe]tes?|sondages?|rapports?|experts?",
  ),
  // Financement.
  mots(
    "financ\\p{L}*|aides|(?:une?|l['’]|d['’]|des|cette|aucune|quelle) ?aide|subvention\\p{L}*|cr[ée]dits?|imp[ôo]ts?",
    "fiscal\\p{L}*|pr[êe]ts?|bourses?|exon[ée]r\\p{L}*|d[ée]duc\\p{L}*|d[ée]dui\\p{L}*|rembours\\p{L}*|prise? en charge",
  ),
  // Résultat (client ou non).
  mots(
    "client[eè]?l?e?s?|t[ée]moign\\p{L}*|accompagn[ée]\\p{L}*|nous avons|r[ée]sultats?|gains?|gagn\\p{L}*|[ée]conomi\\p{L}*",
    "rentab\\p{L}*|productivit[ée]|marges?|chiffres?|b[ée]n[ée]fices?|augment\\p{L}*|r[ée]dui\\p{L}*|r[ée]duc\\p{L}*",
    "baisse\\p{L}*|hausse\\p{L}*|multipli\\p{L}*|divis\\p{L}*",
  ),
  // Promesse, garantie, affirmation absolue, futur.
  mots(
    "garant\\p{L}*|promet\\p{L}*|promess\\p{L}*|assur\\p{L}*|certifi\\p{L}*|certainement|s[ûu]re?s?|s[ûu]rement",
    "toujours|jamais|aucune?|forc[ée]ment|syst[ée]matiquement|in[ée]vitablement|suffit|[ée]limin\\p{L}*|supprim\\p{L}*",
    "meilleur\\p{L}*|seule?s?|uniques?|leader|num[ée]ro",
    "sera|seront|serai|seras|aura|auront|aurai|pourra|pourrez|pourront|va|vont|allez",
    "\\p{L}+(?:erez|irez|drez|rrez|vrez|eront|iront|dront|rront|vront|era|ira|dra)",
  ),
  // Santé, sécurité.
  mots(
    "sant[ée]|s[ée]curit\\p{L}*|s[ée]curis\\p{L}*|s[ûu]ret[ée]|danger\\p{L}*|risqu\\p{L}*|accident\\p{L}*|m[ée]dic\\p{L}*",
    "m[ée]decin\\p{L}*|maladie\\p{L}*|stress\\p{L}*|burn|fatigue\\p{L}*|[ée]puis\\p{L}*|patients?|soins?|hygi[èe]ne",
    "prot[éeè]g\\p{L}*|protect\\p{L}*|donn[ée]es|confidenti\\p{L}*|pirat\\p{L}*|cyber\\p{L}*|fuites?",
  ),
  // Lien, adresse, tableau, entité non décodée.
  /⟦|https?:|www\.|@|\p{L}\.(?:fr|com|org|net|eu|io|ai)(?!\p{L})|&#?\w+;/iu,
];

/**
 * Premiers mots admis : mots-outils. Tout autre premier mot peut être un nom propre (doute). La
 * majuscule de ce mot est la seule tolérée de la phrase.
 */
const OUVREURS: ReadonlySet<string> = new Set(
  (
    "le la les un une des ce cette ces cet il elle ils elles on nous vous chaque votre vos notre nos cela ceci ça " +
    "dans pour avec sans quand lorsque si mais et car donc ainsi en au aux à chez sur sous par de du d l c qu " +
    "plus moins bien souvent parfois enfin ensuite puis alors comme tout toute tous toutes certains certaines " +
    "plusieurs quelques cependant toutefois pourtant concrètement autrement"
  ).split(" "),
);

/** La phrase ENTIÈRE ne contient rien de risqué. */
export function nuanceSansRisque(phrase: string): boolean {
  const t = phrase.replace(/\s+/g, " ").trim();
  const debut = /^[«"“(\s]*(\p{L}+)/u.exec(t);
  if (debut === null || !OUVREURS.has(debut[1]!.toLowerCase())) return false;
  const apresInitiale = t.slice(debut[0].length - debut[1]!.length + 1);
  if (/\p{Lu}/u.test(apresInitiale)) return false;
  if (nombresDe(t).length > 0) return false;
  return !EXCLUSIONS.some((m) => m.test(t));
}

export interface TexteArticle {
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
}

const lisible = (html: string) =>
  html
    .replace(/<a(?=[\s>])[^>]*>/gi, " ⟦lien⟧ ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&(?:rsquo|apos|#39|#8217|#x27);/gi, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

function phrasesDe(a: TexteArticle): string[] {
  const corps = a.bodyHtml
    // Une cellule se lit avec son tableau : toujours un doute.
    .replace(/<table(?=[\s>])[\s\S]*?(?:<\/table>|$)/gi, (t) => `<p>⟦tableau⟧ ${lisible(t)}</p>`)
    // Une liste annoncée par « : » hérite de la phrase qui l'annonce.
    .replace(
      /:(?:\s|&nbsp;)*<\/p>\s*<(ul|ol)(?=[\s>])([\s\S]*?)<\/\1>/gi,
      (_, __, liste: string) => `: ${liste.replace(/<\/?li[^>]*>/gi, " ")}</p>`,
    );
  const blocs = [
    a.directAnswer,
    ...corps.split(/(?=<(?:p|li|h[1-6])[\s>])/i),
    ...a.faq.flatMap((f) => [f.question, f.answer]),
  ];
  return blocs.flatMap((b) => lisible(b).split(/(?<=[.!?…])\s+(?=[«"“(⟦]?\s?\p{Lu})/u));
}

const REMARQUE_GRAVE =
  /contredi|faux|fausse|invent|erron|inexact|contraire|introuvable|aucune source|trompe/i;

/** L'affirmation désigne UNE seule phrase de l'article, et cette phrase ne porte rien de risqué. */
export function nuanceToleree(
  a: TexteArticle,
  affirmation: string,
  remarque?: string | null,
): boolean {
  if (remarque && REMARQUE_GRAVE.test(remarque)) return false;
  const cherche = normaliserTitre(affirmation);
  if (cherche.split(" ").length < 3) return false;
  const porteuses = phrasesDe(a).filter((p) => ` ${normaliserTitre(p)} `.includes(` ${cherche} `));
  return porteuses.length === 1 && nuanceSansRisque(porteuses[0]!);
}
