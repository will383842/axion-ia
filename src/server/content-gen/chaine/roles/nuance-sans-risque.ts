/**
 * C44 : une affirmation « a_nuancer » peut-elle n'être qu'un AVERTISSEMENT ? Code pur, jamais le
 * modèle. Non, sauf si la phrase entière de l'article qui la porte, retrouvée une seule fois,
 * correspond du début à la fin à l'une des `TOURNURES_ADMISES` (liste fermée). Les exclusions et le
 * contexte restent une seconde protection. Au moindre doute : non (la ligne reste bloquante).
 */
import { decouperEnPhrases } from "./abreviations";
import { ATTRIBUE } from "../../fact-check/blocs-exemple";
import { NOMS_D_OUTILS } from "../noms-outils";
import { nombresDe } from "./nombres";
import { normaliserTitre } from "./structure-hn";

/** Code des avertissements (classé FORME dans `fond-forme.ts`). */
export const CODE_A_NUANCER = "affirmation_a_nuancer";

const mots = (...alternatives: string[]) =>
  new RegExp(`(?<![\\p{L}])(?:${alternatives.join("|")})(?![\\p{L}])`, "iu");

// Chiffre et date : la phrase les contrôle déjà ailleurs.
const CHIFFRES_ET_DATES: ReadonlyArray<RegExp> = [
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
];

/** Mots des définitions générales (« le taux de marge », « le coût de revient »). */
const COUT = mots("prix|co[ûu]t\\p{L}*");
const MARGE = mots("marges?");
/** « Les barèmes de prix et les réductions » : le nom seul, jamais le verbe « réduire ». */
const REDUCTION = mots("r[ée]ductions?");
/** Proportion dite en mots, protection, pénalité ; « taux de marque », souvent confondu avec la marge. */
const AUTRES_ALLEGATIONS = mots(
  "doubl\\p{L}*|tripl\\p{L}*|quadrupl\\p{L}*|moiti[ée]|tiers|quarts?|plupart|[ée]vit\\p{L}*|coupures?|p[ée]nalit\\p{L}*|taux de marque",
);

const ARGENT: ReadonlyArray<RegExp> = [
  // Prix, montant.
  mots(
    "euros?|tarifs?|montants?|gratuit\\p{L}*|payant\\p{L}*|paie\\p{L}*|pay[ée]\\p{L}*",
    "budgets?|devis|frais|honoraires|somme|cher|ch[eè]res?|factur[ée]\\p{L}*",
  ),
];

/** Obligation, sanction, organisme, financement, résultat, client, promesse, santé, sécurité, lien. */
const SENSIBLES: ReadonlyArray<RegExp> = [
  // Résultat (client ou non).
  mots(
    "client[eè]?l?e?s?|t[ée]moign\\p{L}*|accompagn[ée]\\p{L}*|nous avons|r[ée]sultats?|gains?|gagn\\p{L}*|[ée]conomi\\p{L}*",
    "rentab\\p{L}*|productivit[ée]|chiffres?|b[ée]n[ée]fices?|augment\\p{L}*|r[ée]dui\\p{L}*",
    "baisse\\p{L}*|hausse\\p{L}*|multipli\\p{L}*|divis\\p{L}*",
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
  // Obligation, interdiction et travail, dites autrement.
  mots(
    "tenue?s?|n[ée]cessaire\\p{L}*|requis\\p{L}*|requi[eè]r\\p{L}*|prohib\\p{L}*|dispens\\p{L}*|d[ée]clar\\p{L}*",
    "licenci\\p{L}*|refus\\p{L}*|employeurs?|salari[ée]\\p{L}*|registres?|inspection\\p{L}*|contr[ôo]l(?:e|ent|er)\\b",
  ),
  // Sigles et organismes écrits en minuscules, banques, territoire.
  mots(
    "rgpd|rgaa|cnil|cpf|rncp|tva|cse|dpo|duerp|dreets|carsat|msa|cci|cma|dgccrf|anssi|hds|iso|nis2|dora|aipd",
    "banques?|r[ée]gion\\p{L}*|d[ée]partement\\p{L}*|mairies?|pr[ée]fet\\p{L}*",
  ),
  // Financement, dit autrement.
  mots("en charge|co-?financ\\p{L}*|[ée]ligib\\p{L}*|suppl[ée]ment\\p{L}*"),
  // Résultat, dit autrement ; accompagnement ; satisfaction.
  mots(
    "accompagn\\p{L}*|diminu\\p{L}*|all[ée]g\\p{L}*|am[ée]lior\\p{L}*|optimis\\p{L}*|acc[ée]l[èe]r\\p{L}*|minimis\\p{L}*",
    "maximis\\p{L}*|limit\\p{L}*|raccourci\\p{L}*|accro[îi]\\p{L}*|renforc\\p{L}*|boost\\p{L}*|d[ée]cupl\\p{L}*|satisf\\p{L}*",
    "reprenons|fin aux?|mettre fin",
  ),
  // Futur : toute forme en -ra, -ront, -rez, -rons, -rai, -ras (au doute : bloquant).
  mots("\\p{L}+(?:ra|ront|rez|rons|rai|ras)"),
  // Ordinaux, collectifs, généralisations.
  mots(
    "\\p{L}+i[èe]mes?|(?:huit|neuv|diz|douz|quinz|vingt|trent|quarant|cinquant|soixant|septant|cent)aines?",
    "(?:tous|toutes) (?:les|ces|vos|nos|des)",
  ),
  // Noms d'outils et d'éditeurs courants, même en minuscules (liste hors des rôles).
  mots(NOMS_D_OUTILS),
  // Santé, sécurité du corps et des locaux.
  mots(
    "postur\\p{L}*|soulag\\p{L}*|douleurs?|dos|troubles?|blessur\\p{L}*|incendi\\p{L}*|[ée]lectri\\p{L}*|multiprises?",
    "br[ûu]l\\p{L}*|intoxi\\p{L}*|provoqu\\p{L}*",
  ),
  // Passé composé d'une personne ou d'une structure (« un artisan a repris … ») : témoignage.
  /(?<![\p{L}])(?:artisans?|entreprises?|dirigeante?s?|commer[çc]ante?s?|patrons?|g[ée]rante?s?|soci[ée]t[ée]s?|cabinets?|ateliers?|associations?|collectivit[ée]s?|[ée]quipes?|tpe|pme|ind[ée]pendante?s?)(?![\p{L}])[^.!?]*?(?<![\p{L}])(?:a|ont|avait|avaient)\s+(?:\p{L}+\s+){0,2}?\p{L}+(?:é|ée|és|ées|i|is|it|u|us|ert)(?![\p{L}])/iu,
  // Lien, adresse, tableau, entité non décodée.
  /⟦|https?:|www\.|@|\p{L}\.(?:fr|com|org|net|eu|io|ai)(?!\p{L})|&#?\w+;/iu,
];

const EXCLUSIONS: ReadonlyArray<RegExp> = [
  ...CHIFFRES_ET_DATES,
  COUT,
  MARGE,
  REDUCTION,
  ...ARGENT,
  ...SENSIBLES,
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

/** La famille « promesse » prend la préposition « sur » pour « sûr » : on la retire avant. */
const sansSur = (t: string) => t.replace(/(?<![\p{L}])sur(?![\p{L}])/giu, " ");

/** Ce qu'une phrase à chiffre repris d'un exemple ne doit jamais porter (`chiffres-admis.ts`). */
export const porteAutreSens = (t: string): boolean =>
  MARGE.test(t) ||
  REDUCTION.test(t) ||
  AUTRES_ALLEGATIONS.test(t) ||
  ATTRIBUE.test(t) ||
  SENSIBLES.some((m) => m.test(sansSur(t)));

/** Obligation, droit, financement, résultat, généralisation, argent ou proportion. */
export const porteFamilleSensible = (t: string): boolean =>
  [MARGE, REDUCTION, AUTRES_ALLEGATIONS, ...ARGENT, ...SENSIBLES].some((m) => m.test(sansSur(t)));

const ouvreurDe = (t: string) => /^[«"“(\s]*(\p{L}+)/u.exec(t);

/**
 * Début sur un mot-outil (pas un nom propre) et aucune famille sensible. Argent en général toléré
 * pour les seuls « prix », « coût », « marge » et « réductions » : une définition reste une note.
 */
export function sansFamilleSensible(phrase: string): boolean {
  const debut = ouvreurDe(phrase);
  return (
    debut !== null &&
    OUVREURS.has(debut[1]!.toLowerCase()) &&
    !ATTRIBUE.test(phrase) &&
    ![AUTRES_ALLEGATIONS, ...ARGENT, ...SENSIBLES].some((m) => m.test(sansSur(phrase)))
  );
}

/** Chiffre ou famille exclue : sert à la phrase ET à son contexte. */
const risque = (t: string): boolean => nombresDe(t).length > 0 || EXCLUSIONS.some((m) => m.test(t));

/** Début (après un éventuel « En général, ») qui reprend la phrase précédente. */
const DEBUT_REPRIS =
  /^[«"“(\s]*(?:[^,.!?]{0,30},\s*)?(?:il|elle|ils|elles|cela|ceci|ça|celle-ci|celui-ci|ceux-ci|celles-ci)(?![\p{L}-])/iu;
/** « Il » impersonnel évident : il ne reprend rien. */
const IL_IMPERSONNEL =
  /^[«"“(\s]*(?:[^,.!?]{0,30},\s*)?il\s+(?:(?:ne\s+|n['’])?(?:faut|y\s+a|convient|suffit|reste|arrive)|(?:ne\s+)?s['’]agit|est\s+(?:souvent\s+|parfois\s+)?(?:utile|pr[ée]f[ée]rable|possible|conseill[ée]|important|pratique|fr[ée]quent|courant|rare|simple|plus simple)\s+(?:de\s|d['’]|que\s|qu['’]))/iu;
/** Reprise au milieu de la phrase : « elle l'est », « en bénéficie ». */
const REPRISE_DEDANS =
  /(?<![\p{L}])(?:(?:il|elle|ils|elles)\s+(?:(?:ne|n['’])\s*)?(?:l['’](?:est|a|était)|les?\s+(?:sont|ont|est))|en\s+(?:b[ée]n[ée]fici|profit|rel[èe]v)\p{L}*|(?:celle|celui|ceux|celles)-(?:ci|l[àa]))(?![\p{L}])/iu;

const reprend = (t: string): boolean =>
  REPRISE_DEDANS.test(t) || (DEBUT_REPRIS.test(t) && !IL_IMPERSONNEL.test(t));

const tournure = (forme: string) => new RegExp(`^${forme}\\.$`, "u");

/**
 * Seules phrases admises : conseils de méthode de rédaction, sans effet, résultat, loi, organisme,
 * argent, proportion, santé, promesse, comparaison ni nom propre. Chaque partie variable est une
 * petite liste de mots ; aucune partie libre. Première lettre en minuscule, apostrophe droite.
 */
export const TOURNURES_ADMISES: ReadonlyArray<RegExp> = [
  tournure(
    "il est (?:souvent |parfois )?utile de (?:relire|reformuler) (?:le|son|votre) (?:texte|message|document|brouillon) avant de (?:l'envoyer|le partager|le classer)",
  ),
  tournure(
    "il est (?:souvent |parfois )?utile de (?:noter|lister) (?:les|ses|vos) (?:idées|questions) avant de (?:rédiger|commencer à écrire)",
  ),
  tournure(
    "pour commencer, (?:notez|listez) (?:vos|les) (?:idées|questions) dans un (?:brouillon|carnet)",
  ),
  tournure(
    "vous pouvez (?:aussi )?(?:relire|reformuler) (?:votre|le) (?:texte|message|brouillon) à voix haute",
  ),
  tournure("dans un (?:texte|message|document), chaque idée peut avoir son paragraphe"),
  tournure(
    "vous pouvez (?:aussi )?(?:commencer|terminer) par une (?:question|phrase) (?:simple|courte)",
  ),
];

function tournureAdmise(phrase: string): boolean {
  const t = phrase.normalize("NFC").replace(/’/g, "'");
  const forme = t.charAt(0).toLowerCase() + t.slice(1);
  return TOURNURES_ADMISES.some((m) => m.test(forme));
}

/** La phrase ENTIÈRE est une tournure admise et ne contient rien de risqué. */
export function nuanceSansRisque(phrase: string): boolean {
  const t = phrase.replace(/\s+/g, " ").trim();
  if (!tournureAdmise(t)) return false;
  const debut = ouvreurDe(t);
  if (debut === null || !OUVREURS.has(debut[1]!.toLowerCase())) return false;
  const apresInitiale = t.slice(debut[0].length - debut[1]!.length + 1);
  if (/\p{Lu}/u.test(apresInitiale)) return false;
  return !reprend(t) && !risque(t);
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

interface PhraseLue {
  readonly texte: string;
  /** Ce qui gouverne la phrase : intertitres de sa section, question, paragraphe avant la liste. */
  readonly contexte: ReadonlyArray<string>;
}

const couper = (t: string): string[] =>
  decouperEnPhrases(t, /(?<=[.!?…])\s+(?=[«"“(⟦]?\s?\p{Lu})/u);
const lues = (bloc: string, contexte: ReadonlyArray<string>): PhraseLue[] =>
  couper(lisible(bloc)).map((texte) => ({ texte, contexte }));

function phrasesDuCorps(bodyHtml: string): PhraseLue[] {
  const corps = bodyHtml
    // Une cellule se lit avec son tableau : toujours un doute.
    .replace(/<table(?=[\s>])[\s\S]*?(?:<\/table>|$)/gi, (t) => `<p>⟦tableau⟧ ${lisible(t)}</p>`)
    // Une liste annoncée par « : » hérite de la phrase qui l'annonce.
    .replace(
      /:(?:\s|&nbsp;)*<\/p>\s*<(ul|ol)(?=[\s>])([\s\S]*?)<\/\1>/gi,
      (_, __, liste: string) => `: ${liste.replace(/<\/?li[^>]*>/gi, " ")}</p>`,
    );
  const sortie: PhraseLue[] = [];
  let titres: Array<{ niveau: number; texte: string }> = [];
  let paragraphe = "";
  let annonce = "";
  let listes = 0;
  for (const bloc of corps.split(/(?=<(?:p|li|h[1-6]|ul|ol)[\s>])|(?<=<\/(?:ul|ol)>)/i)) {
    const niveau = /^<h([1-6])[\s>]/i.exec(bloc)?.[1];
    if (niveau !== undefined) {
      titres = titres.filter((t) => t.niveau < Number(niveau));
      paragraphe = "";
    }
    if (/^<(?:ul|ol)[\s>]/i.test(bloc)) {
      if (listes === 0) annonce = paragraphe;
      listes += 1;
    }
    const contexte = titres.map((t) => t.texte);
    if (listes > 0 && annonce !== "") contexte.push(annonce);
    sortie.push(...lues(bloc, contexte));
    if (niveau !== undefined) {
      titres.push({ niveau: Number(niveau), texte: lisible(bloc) });
    } else if (listes === 0 && lisible(bloc) !== "") paragraphe = lisible(bloc);
    listes = Math.max(0, listes - (bloc.match(/<\/(?:ul|ol)>/gi)?.length ?? 0));
    if (listes === 0 && /<\/(?:ul|ol)>/i.test(bloc)) paragraphe = "";
  }
  return sortie;
}

function phrasesDe(a: TexteArticle): PhraseLue[] {
  return [
    ...lues(a.directAnswer, []),
    ...phrasesDuCorps(a.bodyHtml),
    ...a.faq.flatMap((f) => [...lues(f.question, []), ...lues(f.answer, [lisible(f.question)])]),
  ];
}

/**
 * Remarque du vérificateur : seule une remarque faite ENTIÈREMENT de tournures de style connues
 * laisse passer. Tout autre mot (refus, source, négation…) garde la ligne bloquante.
 */
const MOTS_DE_STYLE: ReadonlySet<string> = new Set(
  (
    "nuancer nuance préciser formulation ajouter ton trop général générale affirmatif affirmative " +
    "souvent en ou et un une peu légèrement à a phrase affirmation la le de revoir"
  ).split(" "),
);
const TOURNURE = /^(?:nuancer|préciser|formulation|ajouter|ton|trop)$/;

function remarqueAnodine(remarque: string): boolean {
  if (remarque.trim() === "") return true;
  // Tout caractère hors lettres et ponctuation simple (chiffre, signe) : doute.
  if (/[^\p{L}\s.,;:'’"«»()-]/u.test(remarque)) return false;
  const vus = remarque.toLowerCase().match(/\p{L}+/gu) ?? [];
  return vus.every((m) => MOTS_DE_STYLE.has(m)) && vus.some((m) => TOURNURE.test(m));
}

/** L'affirmation désigne UNE seule phrase de l'article, et rien de risqué ne la porte ni ne la gouverne. */
export function nuanceToleree(
  a: TexteArticle,
  affirmation: string,
  remarque?: string | null,
): boolean {
  if (remarque && !remarqueAnodine(remarque)) return false;
  const cherche = normaliserTitre(affirmation);
  if (cherche.split(" ").length < 3) return false;
  const porteuses = phrasesDe(a).filter((p) =>
    ` ${normaliserTitre(p.texte)} `.includes(` ${cherche} `),
  );
  const [porteuse] = porteuses;
  return (
    porteuses.length === 1 && nuanceSansRisque(porteuse!.texte) && !porteuse!.contexte.some(risque)
  );
}
