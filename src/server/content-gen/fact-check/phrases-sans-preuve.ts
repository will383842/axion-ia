/**
 * Phrases qui affirment un résultat SANS chiffre ni guillemets, donc invisibles pour l'extracteur
 * d'affirmations (`claims-extractor`) :
 *  - `promesse` : résultat promis au lecteur (« va doubler », « c'est garanti », « sinon vous êtes
 *    remboursé », « vous allez économiser ») ;
 *  - `client-nomme` : une entreprise ou une personne nommée à qui l'on prête un résultat (« La société
 *    Duval, à Lyon, a récupéré deux jours par semaine »).
 *
 * Elles sont montrées au vérificateur de faits EN PLUS des autres (`verifier-phrases-sans-preuve`) et,
 * quand la publication se ferait sans relecture humaine, elles gardent l'article à relire
 * (`quality/phrases-sans-preuve-publication`). Jamais un blocage pour une personne qui approuve.
 *
 * Ne sont PAS relevées : la garantie de la maison écrite mot pour mot comme dans les tarifs, une phrase
 * négative ou une question, une mise en garde contre ces promesses, un organisme public cité avec un
 * lien du catalogue dans le même paragraphe, un exemple annoncé clairement comme fictif.
 *
 * Module PUR : aucune base, aucun réseau, aucun modèle.
 */

import { detectHallucinations } from "@/data/external-links/helpers";
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { retirerSectionSourcesPlateforme, splitSentences } from "./claims-extractor";

export type GenrePhraseSansPreuve = "promesse" | "client-nomme";

export interface PhraseSansPreuve {
  readonly phrase: string;
  readonly genre: GenrePhraseSansPreuve;
  /** Vrai si le paragraphe porte un lien du catalogue : le vérificateur peut alors la confirmer. */
  readonly sourcee: boolean;
}

/** Longueur gardée d'une phrase (même borne que l'extracteur d'affirmations). */
const PHRASE_MAX = 280;

/** Minuscules, sans accents, apostrophes unifiées. Garde la LONGUEUR : les positions restent justes. */
function plier(t: string): string {
  return Array.from(t.normalize("NFC"), (c) => {
    if (/[\u2018\u2019\u02BC]/.test(c)) return "'";
    const base = c
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    return base.length === c.length ? base : c;
  }).join("");
}

const normaliser = (t: string): string => plier(t.replace(/[\s\u00a0\u202f]+/g, " ").trim());

const B = "(?<![a-z0-9])";
const E = "(?![a-z0-9])";
const mot = (source: string): RegExp => new RegExp(`${B}(?:${source})${E}`, "g");

/** Ce dont une promesse commerciale parle. */
const AFFAIRE =
  "chiffres? d'affaires|marges?|benefices?|ventes|rentabilite|productivite|resultats?|gains?|economies?|charges?|couts?|depenses?|factures?|tresorerie|croissance|carnet de commandes|commandes|retour sur investissement|roi|temps|heures?|journees?|clients?|clientele|argent";
const RESULTAT_PROMIS =
  "(?:chiffres? d'affaires|marges?|ventes|rentabilite|productivite|resultats?|gains?|economies?|croissance|retour sur investissement|roi|hausse|succes|reussite)";
const ADVERBES = "(?:[a-z'-]+ ){0,3}";
const A_LECTEUR = mot("votre|vos|vous");
const SUJET_AFFAIRE = mot(AFFAIRE);

/** Hausse annoncée : de coûts ou de dépenses, c'est une mise en garde, pas une promesse. */
const HAUSSE =
  /doubl|tripl|quadrupl|decupl|multipli|explos|augment|grimp|progress|bondi|decoll|s'envol/;
const COUT = mot("charges?|couts?|depenses?|factures?");
const GAIN = mot(
  "chiffres? d'affaires|marges?|benefices?|ventes|rentabilite|productivite|resultats?|gains?|economies?|tresorerie|croissance|commandes|retour sur investissement|roi|clients?|clientele|argent",
);
/** Résultat revenant au lecteur, avec au plus un adjectif entre « votre » et lui. */
const VOTRE_RESULTAT = `(?:votre|vos) (?:[a-z'-]+ )?${RESULTAT_PROMIS}`;
const MULTIPLIER = "(?:doubl|tripl|quadrupl|decupl|multipli|boost|augment)";

/** Impératif (« Divisez… ») ou « vous divisez… ». */
const ORDRE = "(?:(?<=^|[.!:;,] )|vous )";
const PART = "(?:par (?:deux|trois|quatre|cinq|dix|[0-9]+)|de moitie|d'un (?:tiers|quart))";
const POSTE =
  "(?:votre|vos) (?:[a-z'-]+ )?(?:charges?|couts?|depenses?|factures?|frais|temps|delais?)";
const NOMBRE =
  "(?:une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|[0-9]+|plusieurs|des|quelques)";
const DUREE = "(?:minutes?|heures?|jours?|journees?|demi-journees?|semaines?)";

const PROMESSES: ReadonlyArray<{
  readonly re: RegExp;
  /** La phrase doit aussi correspondre à l'un de ces motifs. */
  readonly exige?: ReadonlyArray<RegExp>;
  /** Vrai : précédé de « si », « quand »…, c'est une hypothèse, pas une promesse. */
  readonly horsHypothese?: boolean;
}> = [
  // Au présent : « votre marge double », « vos ventes explosent ».
  {
    re: mot(
      `${VOTRE_RESULTAT} (?:[a-z'-]+ ){0,2}(?:doublen?t?|triplen?t?|quadruplen?t?|decuplen?t?|explosen?t?|bondit|bondissent|decollen?t?|s'envolen?t?|augmenten?t?|grimpen?t?|progressen?t?)`,
    ),
    horsHypothese: true,
  },
  // « L'IA double votre chiffre d'affaires », « fait exploser vos ventes ».
  {
    re: mot(
      `(?:${MULTIPLIER}(?:e|ent|era|eront|ie|ient)|double|doublent|triple|triplent|fait (?:exploser|grimper|decoller|bondir|doubler|tripler)|font (?:exploser|grimper|decoller|bondir|doubler|tripler)) ${VOTRE_RESULTAT}`,
    ),
    horsHypothese: true,
  },
  // À l'impératif (ou « vous doublez ») : « Doublez votre chiffre d'affaires ».
  {
    re: mot(
      `(?:(?<=^|[.!:;,] )|vous )(?:${MULTIPLIER}(?:ez|iez)|faites (?:exploser|grimper|decoller|bondir|doubler|tripler)) ${VOTRE_RESULTAT}`,
    ),
    horsHypothese: true,
  },
  // « Divisez vos coûts par deux », « Réduisez vos charges de moitié ».
  {
    re: mot(
      `${ORDRE}(?:divisez|reduisez|diminuez|baissez) (?:${POSTE} (?:[a-z'-]+ ){0,3}${PART}|${PART} ${POSTE})`,
    ),
    horsHypothese: true,
  },
  // « Vous gagnez deux heures par jour » : une durée chiffrée, pas « vous gagnez à commencer petit ».
  {
    re: mot(
      `${ORDRE}(?:gagnez|economisez|recuperez|liberez) (?:${NOMBRE}) ${DUREE} (?:par|chaque|toutes les|tous les)`,
    ),
    horsHypothese: true,
  },
  // Au passif : « votre productivité sera multipliée par deux », « vos charges seront divisées ».
  {
    re: mot(
      `${VOTRE_RESULTAT} (?:[a-z'-]+ ){0,3}(?:sera|seront|est|sont|va etre|vont etre) (?:[a-z'-]+ ){0,2}(?:multipliee?s?|doublee?s?|triplee?s?|quadruplee?s?|decuplee?s?|augmentee?s?|boostee?s?)`,
    ),
    horsHypothese: true,
  },
  {
    re: mot(
      "(?:votre|vos) (?:[a-z'-]+ )?(?:charges?|couts?|depenses?|factures?) (?:[a-z'-]+ ){0,3}(?:sera|seront|va etre|vont etre) (?:[a-z'-]+ ){0,2}(?:divisee?s?|reduite?s?|allegee?s?)",
    ),
    horsHypothese: true,
  },
  // « Votre chiffre d'affaires va doubler », « vos ventes tripleront ».
  {
    re: mot(
      `(?:va|vont) ${ADVERBES}(?:doubler|tripler|quadrupler|decupler|exploser|bondir|decoller|s'envoler|augmenter|grimper|progresser|chuter|fondre|baisser|diminuer)|(?:doubl|tripl|quadrupl|decupl|explos|augment|grimp|progress|baiss|diminu)er(?:a|ont)|bondir(?:a|ont)`,
    ),
    exige: [mot("votre|vos"), SUJET_AFFAIRE],
  },
  {
    re: mot(
      `(?:chiffres? d'affaires|marges?|benefices?|ventes|rentabilite|productivite) (?:[a-z'-]+ ){0,4}(?:va|vont) ${ADVERBES}(?:doubler|tripler|quadrupler|decupler|exploser|bondir|decoller|s'envoler)`,
    ),
  },
  // « Vous allez économiser », « vous gagnerez » (sauf « vous gagnerez à comparer », un conseil).
  {
    re: mot(
      `vous (?:allez|etes (?:sur|certain|assure)e?s? de) ${ADVERBES}(?:economiser|gagner(?! a [a-z]+[ei]r)|doubler|tripler|multiplier|rentabiliser|recuperer)|vous (?:y |en |nous )?(?:economiserez|gagnerez(?! a [a-z]+[ei]r)(?! (?:du |un peu de |beaucoup de )?temps (?:[a-z'-]+ ){0,2}en [a-z]+ant(?![^,;:.!?]*(?:notre|nos|cette methode|cette solution)))|doublerez|triplerez|multiplierez|rentabiliserez|recupererez)`,
    ),
    exige: [
      mot(`${AFFAIRE}|economiser|economiserez|rentabiliser|rentabiliserez|investissement|mise`),
    ],
  },
  {
    re: mot(
      `vous (?:allez ${ADVERBES}(?:reduire|augmenter|ameliorer|baisser|diviser|liberer)|(?:reduirez|augmenterez|ameliorerez|baisserez|diviserez|libererez))`,
    ),
    exige: [
      mot(
        "chiffres? d'affaires|marges?|benefices?|ventes|rentabilite|productivite|charges|couts?|depenses?|tresorerie",
      ),
    ],
  },
  // « C'est garanti », « résultats garantis », « nous vous garantissons ».
  {
    re: mot(
      "c'est (?:[a-z]+ )?garanti|(?<=^|, |: )garanti(?= *(?:!|\\.?$))|garanti(?:e|s|es)? (?:sans effort|des (?:le|la|les) (?:premier|premiere|premieres|premiers)|a coup sur)|nous (?:vous )?(?:le |la )?(?:garantissons|promettons)|on vous (?:le |la )?(?:garantit|promet)|je vous (?:le |la )?(?:garantis|promets)",
    ),
  },
  {
    re: mot(
      `${RESULTAT_PROMIS} (?:(?:de|en) [a-z'-]+ )?(?:(?:est|sont|sera|seront|reste|restent) )?(?:[a-z]+ment )?(?:garanti|assure)(?:e|s|es)?(?! par)|garanti(?:t|ssent|ra|ront) (?:[a-z'-]+ ){0,4}${RESULTAT_PROMIS}`,
    ),
  },
  // « Sinon vous êtes remboursé », « nous vous remboursons ». « Remboursé par l'assurance » : non.
  {
    re: mot(
      "(?:sinon|sans quoi|autrement|faute de quoi)(?:,)? (?:[a-z',-]+ ){0,5}rembours(?:e|ee|es|ees|ons|era|erons)(?! par)|satisfaite?s? ou remboursee?s?|vous (?:etes|serez|seriez|est|sera|serait) (?:[a-z'-]+ ){0,2}remboursee?s?(?! par)|(?:nous|on) vous rembours(?:e|ons|erons|era)",
    ),
  },
];

/** Mise en garde : la phrase parle des promesses des autres, elle n'en fait pas. */
const MISE_EN_GARDE =
  /(?<![a-z])(?:mefiez|mefiance|mefier|fuyez|fuir|arnaques?|trompeu(?:r|rs|se|ses)|mensong[a-z]+)(?![a-z])|(?<![a-z])(?:prestataires?|vendeurs?|commercial|commerciaux|editeurs?|offres?|publicites?|discours|agences?) (?:[a-z'-]+ ){0,3}(?:qui|quand il|lorsqu'il) (?:[a-z'-]+ ){0,2}(?:promet(?:tent)?|garanti(?:t|ssent)|assure(?:nt)?|annonce(?:nt)?|jure(?:nt)?)(?![a-z])/;

/** Négation dans la MÊME proposition que la promesse (une négation d'une autre proposition n'excuse rien). */
function estNiee(phrase: string, debut: number, fin: number): boolean {
  const avant =
    phrase
      .slice(0, debut)
      .split(/[,;:.!?]/)
      .pop() ?? "";
  const apres = /^[^,;:.!?]{0,25}/.exec(phrase.slice(fin))?.[0] ?? "";
  const proposition = `${avant}${phrase.slice(debut, fin)}`;
  return (
    /(?<![a-z])(?:ne |n'|aucune?(?![a-z])|jamais(?![a-z])|personne ne |sans (?:garantie|promesse)|ni )/.test(
      proposition,
    ) || /^ (?:pas|jamais|en rien|rien)(?![a-z])/.test(apres)
  );
}

/** La proposition (entre deux ponctuations) qui porte la promesse. */
function proposition(phrase: string, debut: number, fin: number): string {
  const avant =
    phrase
      .slice(0, debut)
      .split(/[,;:.!?]/)
      .pop() ?? "";
  const apres = /^[^,;:.!?]*/.exec(phrase.slice(fin))?.[0] ?? "";
  return `${avant}${phrase.slice(debut, fin)}${apres}`;
}

const HYPOTHESE = /(?<![a-z])(?:si|s'il|s'ils|quand|lorsque|lorsqu'[a-z]+|des que)(?![a-z])/;

/** « Vos dépenses vont exploser » : une hausse de coûts, sans aucun gain dans la proposition. */
function hausseDeCouts(clause: string, promesse: string): boolean {
  return (
    HAUSSE.test(promesse) &&
    new RegExp(COUT.source).test(clause) &&
    !new RegExp(GAIN.source).test(clause)
  );
}

/** « Vous êtes remboursé si… » reste une promesse ; une question n'en est pas une. */
function estPromesse(phraseBrute: string): boolean {
  const p = normaliser(phraseBrute);
  if (p.endsWith("?")) return false;
  return PROMESSES.some(({ re, exige, horsHypothese }) => {
    if (exige && !exige.every((x) => new RegExp(x.source).test(p))) return false;
    return [...p.matchAll(re)].some((m) => {
      const fin = m.index + m[0].length;
      const clause = proposition(p, m.index, fin);
      if (MISE_EN_GARDE.test(clause) || estNiee(p, m.index, fin)) return false;
      if (horsHypothese && HYPOTHESE.test(clause.slice(0, clause.indexOf(m[0])))) return false;
      return !hausseDeCouts(clause, m[0]);
    });
  });
}

// ─── Client ou personne nommés, avec un résultat ────────────────────────────────────────────────

const NOM = String.raw`\p{Lu}[\p{L}\p{N}'’&.-]*`;
const D = String.raw`(?<![\p{L}\p{N}])`;
const F = String.raw`(?![\p{L}\p{N}])`;
const STRUCTURE =
  "société|entreprise|PME|TPE|cabinet|agence|garage|boulangerie|pâtisserie|boucherie|menuiserie|plomberie|imprimerie|restaurant|hôtel|atelier|maison|groupe|start-up|startup|association|fédération|pharmacie|clinique|commerce|boutique|magasin|exploitation|domaine|transporteur|artisan|scierie|métallerie|serrurerie|usine|coopérative|mairie|commune|SAS|SARL|EURL|SASU|SCOP|SCI";
const FONCTION =
  "gérante?|dirigeante?|patronne?|patron|présidente?|fondateur|fondatrice|cofondateur|cofondatrice|directeur|directrice|responsable|artisane?|commerçante?|chef|cheffe|boulanger|boulangère|plombier|menuisier|avocate?|comptable|restaurateur|restauratrice|hôtelière?|consultante?|assistante?|secrétaire|cliente?";

/** « la société Duval », « Le garage auto Martin » : première lettre dans les deux casses. */
const STRUCTURES = STRUCTURE.split("|")
  .map((s) =>
    s === s.toUpperCase() ? s : `[${s.charAt(0)}${s.charAt(0).toUpperCase()}]${s.slice(1)}s?`,
  )
  .join("|");
/** Structure suivie d'un nom propre. */
const STRUCTURE_NOMMEE = new RegExp(
  `${D}(?:${STRUCTURES})(?:\\s+\\p{Ll}[\\p{L}'’-]*){0,2}\\s+[«"“]?\\s?(${NOM})`,
  "gu",
);
/** « Sophie Martin, gérante d'une imprimerie, » ou « Paul, plombier à Nantes, ». */
const PERSONNE_ET_FONCTION = new RegExp(
  `${D}(${NOM})(?:\\s+${NOM}){0,2}\\s*,\\s+(?:\\p{Ll}[\\p{L}'’-]*\\s+){0,2}(?:${FONCTION})${F}`,
  "gu",
);
const FONCTION_ET_PERSONNE = new RegExp(
  `${D}(?:${FONCTION})(?:\\s+(?:de|du|des|d['’]|à|chez|en)\\s*[\\p{L}'’-]+){0,2}\\s*,?\\s+(${NOM})`,
  "gu",
);
const CIVILITE = new RegExp(`${D}(?:M\\.|Mme|Mlle|Monsieur|Madame|Me|Maître|Dr)\\s+(${NOM})`, "gu");
const CHEZ = new RegExp(`${D}[Cc]hez\\s+(${NOM})`, "gu");
/** Nom propre sujet direct du résultat : « Duval Transports a réduit », « Sophie a récupéré ». */
const SUJET_DIRECT = new RegExp(
  `${D}(${NOM}(?:\\s+(?:(?:et|&)\\s+)?${NOM}){0,3})(?:\\s*,[^,.!?;]{1,60},)?\\s+(?:a|ont|avait|avaient)\\s`,
  "gu",
);

/** Au présent, avec adverbes : « Duval Transports économise désormais ». */
const SUJET_PRESENT = new RegExp(
  `${D}(${NOM}(?:\\s+(?:(?:et|&)\\s+)?${NOM}){0,3})(?:\\s*,[^,.!?;]{1,60},)?(?:\\s+(?:désormais|aujourd['’]hui|maintenant|aussi|déjà|enfin|ainsi))*\\s+(?:(?:récupère|gagne|économise|double|triple|multiplie|divise|augmente|libère|diminue|rentabilise|retrouve)(?:nt)?|réduit|réduisent)${F}`,
  "gu",
);
/** Un seul mot qui ressemble à un verbe ou à un nom abstrait : « Automatiser libère du temps ». */
const PAS_UN_NOM_SEUL = /(?:er|ir|re|tion|sion|ment|age|ance|ence|isme|ique|ité)s?$/u;

/** Client sans nom : « notre client », « un de nos clients », « une PME que nous accompagnons ». */
const CLIENT_ANONYME = new RegExp(
  `${D}(?:(?<![Ss]i )(?<![Qq]uand )(?:[Uu]n client|[Uu]ne cliente|[Uu]n de mes clients)|[Uu]ne? (?:${STRUCTURES}|${FONCTION})(?=\\s+a(?:\\s+\\p{Ll}+)?\\s+(?:doublé|triplé|quadruplé|multiplié|divisé)\\s)|[Nn]otre client(?:e)?|[Nn]os client(?:e)?s|(?:[Ll]['’])?[Uu]n(?:e)? de nos client(?:e)?s|(?:[Uu]ne?|[Cc]e|[Cc]et|[Cc]ette|[Nn]otre)\\s+(?:${STRUCTURES}|${FONCTION})(?:\\s+\\p{Ll}+){0,2}?\\s+(?:que nous (?:accompagnons|suivons|avons (?:accompagnée?|formée?))|de nos clients|cliente?))${F}`,
  "gu",
);

/** Mots à majuscule qui ne nomment pas un client (début de phrase, outils, éditeurs, la maison). */
const PAS_UN_CLIENT = new RegExp(
  `^(?:${[
    "axion.*",
    "williams.*",
    "la|le|les|l|un|une|des|du|de|ce|cet|cette|ces|cela|ceci|ca|celui|celle|ceux|celles|il|ils|elle|elles|on|nous|vous|tu|je|qui|que|quoi|dont|ou|et|mais|donc|or|car|ni",
    "votre|vos|notre|nos|leur|leurs|son|sa|ses|mon|ma|mes|chaque|tout|tous|toute|toutes|aucun|aucune|personne|chacun|chacune|beaucoup|certains|certaines|plusieurs|quelques|autre|autres|rien|tel|telle",
    "ia|ai|openai|chatgpt|claude|gemini|copilot|mistral|perplexity|anthropic|google|microsoft|meta|apple|amazon|excel|word|outlook|teams|notion|zapier|make|n8n|llama|gpt.*",
    "france|europe|paris|union|etats-unis|chine|allemagne|internet|web",
    "lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre",
    "francaise?s?|europeens?|europeennes?|allemande?s?|americaine?s?|italien(?:ne)?s?|espagnole?s?|belges?|suisses?|britanniques?|chinois(?:e|es)?|japonais(?:e|es)?|canadien(?:ne)?s?|quebecoise?s?",
    "rgpd|cnil|tva|crm|erp|pme|tpe|eti|rh|btp|sav|seo|faq|kpi|roi|it|api|pdf|saas|smic|cse",
  ].join("|")})$`,
);

/** Organismes publics : cités avec un lien du catalogue, ce ne sont pas des clients. */
const ORGANISME_PUBLIC =
  /(?<![\p{L}])(?:France\s+(?:Num|Travail|Stratégie|Relance|2030)|Bpifrance|INSEE|Insee|DARES|Dares|CNIL|ANSSI|OCDE|Eurostat|Urssaf|URSSAF|ADEME|Ademe|DGE|DINUM|Commission européenne|Parlement européen|Banque de France|CCI|CMA|Chambre(?:s)? de(?:s)? (?:commerce|métiers)|minist(?:ère|re)|préfecture|Sénat|Assemblée nationale|Cour des comptes|Conseil (?:régional|départemental|d['’]État)|Région|Métropole|Ville de|commune de|mairie de|service public)/iu;

const VERBE_PASSE =
  "recupere|gagne|economise|double|triple|quadruple|multiplie|reduit|divise|augmente|ameliore|libere|booste|diminue|baisse|supprime|rentabilise|retrouve|accelere|raccourci|allege|developpe|remporte|decroche";
const VERBE_INFINITIF =
  "recuperer|gagner|economiser|doubler|tripler|quadrupler|multiplier|reduire|diviser|augmenter|ameliorer|liberer|booster|diminuer|baisser|supprimer|rentabiliser|retrouver|accelerer|raccourcir|alleger|developper|remporter|decrocher";
/** Écart maximal entre le nom et le verbe : au-delà, le résultat n'est plus prêté à ce nom. */
const ECART_MAX = 120;
/** Après le nom : « a récupéré », « a vu ses ventes doubler ». */
const RESULTAT_PASSE = new RegExp(
  `${B}(?:(?:a|ont|avait|avaient|ayant) (?:[a-z'-]+ ){0,3}(?:${VERBE_PASSE})e?s?|(?:a|ont|avait|avaient) (?:[a-z'-]+ ){0,2}(?:pu|su|reussi a|fini par) (?:[a-z'-]+ ){0,3}(?:${VERBE_INFINITIF})|(?:voit|voient|a vu|ont vu) (?:[a-z'-]+ ){1,6}(?:doubler|tripler|augmenter|baisser|chuter|bondir|fondre|progresser|diminuer))${E}`,
  "g",
);
/** Au présent, le nom doit être le sujet tout proche : « Duval économise ». */
const RESULTAT_PRESENT =
  /(?<!\p{L})(?:(?:récupère|gagne|économise|double|triple|multiplie|divise|augmente|améliore|libère|diminue|rentabilise|retrouve)(?:nt)?|réduit|réduisent)(?!\p{L})/giu;
const ECART_PRESENT = 40;
/** « Deux jours récupérés par la société Duval » : le nom suit le résultat. */
const RESULTAT_PASSIF = new RegExp(
  `${B}(?:${VERBE_PASSE})e?s? (?:[a-z'-]+ ){0,5}(?:par|chez) `,
  "g",
);
const OBJET_RESULTAT = mot(
  `${AFFAIRE}|jours?|semaines?|matinees?|apres-midi|soirees?|delais?|moitie|tiers|devis|impayes?|erreurs?|budget|demandes|contrats?|rendez-vous|saisies?|taches?|papiers?|paperasse|administratif`,
);

/** Exemple annoncé SANS ambiguïté. « Par exemple » ou « l'exemple de Duval » n'en sont pas. */
const EXEMPLE_CLAIR =
  /(?<![a-z])(?:exemple type(?:, non tire d'un client reel)?|(?:exemple|cas|scenario|entreprise|societe|personnage|nom|noms|prenom|client) (?:[a-z]+ )?(?:fictif|fictifs|fictive|imaginaire|invente|inventee|inventes|hypothetique|d'ecole)|non tire d'un client reel|imaginons|imaginez|supposons|prenons un (?:exemple|cas)|a titre d'illustration)(?![a-z])/;

interface NomTrouve {
  readonly nom: string;
  readonly debut: number;
  readonly fin: number;
}

/** Noms propres de la phrase qui peuvent désigner un client ou une personne. */
function nomsDeClient(phrase: string, sourcee: boolean): NomTrouve[] {
  const noms: NomTrouve[] = [];
  for (const re of [
    STRUCTURE_NOMMEE,
    PERSONNE_ET_FONCTION,
    FONCTION_ET_PERSONNE,
    CIVILITE,
    CHEZ,
    SUJET_DIRECT,
    SUJET_PRESENT,
  ]) {
    for (const m of phrase.matchAll(re)) {
      const brut = m[1];
      // « France Travail », avec un lien du catalogue dans le paragraphe : un organisme public sourcé.
      if (!brut || (sourcee && ORGANISME_PUBLIC.test(m[0]))) continue;
      const propres = brut
        .split(/\s+/)
        .map((x) => x.replace(/^[«"“'’]+|[.,»"”'’]+$/g, "").replace(/^[LlDd]['’]/, ""))
        // « L'équipe » : la majuscule était celle de l'article, pas un nom propre.
        .filter((x) => /^\p{Lu}/u.test(x) && !PAS_UN_CLIENT.test(normaliser(x)));
      // Une suite de mots à majuscule compte dès que l'un d'eux n'est ni un mot courant ni un outil.
      if (propres.length === 0) continue;
      if (re === SUJET_PRESENT && !/\s/.test(brut) && PAS_UN_NOM_SEUL.test(brut)) continue;
      const debut = m.index + m[0].indexOf(brut);
      noms.push({ nom: propres.join(" "), debut, fin: debut + brut.length });
    }
  }
  for (const m of phrase.matchAll(CLIENT_ANONYME)) {
    noms.push({ nom: m[0], debut: m.index, fin: m.index + m[0].length });
  }
  return noms;
}

function clientAvecResultat(phrase: string, nomsConnus: string, sourcee: boolean): boolean {
  if (phrase.trim().endsWith("?")) return false;
  const p = plier(phrase);
  if (!new RegExp(OBJET_RESULTAT.source).test(p)) return false;
  const affirmes = (re: RegExp, texte: string) =>
    [...texte.matchAll(re)]
      .map((m) => ({ debut: m.index, fin: m.index + m[0].length }))
      .filter((r) => !estNiee(p, r.debut, r.fin));
  const passes = affirmes(RESULTAT_PASSE, p);
  const presents = affirmes(RESULTAT_PRESENT, phrase);
  const passifs = affirmes(RESULTAT_PASSIF, p);
  if (passes.length + presents.length + passifs.length === 0) return false;
  const avant = (n: NomTrouve, r: { debut: number }, max: number) =>
    r.debut >= n.debut && r.debut - n.fin <= max;
  return nomsDeClient(phrase, sourcee).some(
    (n) =>
      // Actualité : une entreprise nommée par la dépêche n'est pas inventée par le rédacteur.
      !(nomsConnus !== "" && nomsConnus.includes(normaliser(n.nom))) &&
      (passes.some((r) => avant(n, r, ECART_MAX)) ||
        presents.some((r) => avant(n, r, ECART_PRESENT)) ||
        passifs.some((r) => n.debut >= r.fin && n.debut - r.fin <= ECART_PRESENT)),
  );
}

// ─── Découpage et relevé ────────────────────────────────────────────────────────────────────────

const texteNu = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&rsquo;|&#8217;|&apos;|&#39;/gi, "’")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .replace(/ ([,.])/g, "$1")
    .trim();

/**
 * Phrases de la maison, mot pour mot : retirées avant toute lecture. Une version changée ou tronquée
 * (« la journée vous est remboursée ») n'est pas la règle des tarifs : elle reste relevée.
 */
const TEXTES_MAISON: ReadonlyArray<RegExp> = [GARANTIE_PHRASE, CONDITION_GARANTIE].map(
  (t) =>
    new RegExp(
      t
        .trim()
        .split(/[\s\u00a0\u202f]+/)
        .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]"))
        .join("[\\s\\u00a0\\u202f]+"),
      "giu",
    ),
);

export const sansTextesMaison = (texte: string): string =>
  TEXTES_MAISON.reduce((t, re) => t.replace(re, " "), texte).trim();

export interface OptionsReleve {
  /** Texte de la dépêche d'une actualité : les noms qu'elle porte ne sont pas des clients inventés. */
  readonly texteSource?: string;
}

/** Relève les phrases d'un HTML (ou d'un texte nu), bloc par bloc. */
export function releverPhrasesSansPreuve(
  html: string,
  options: OptionsReleve = {},
): ReadonlyArray<PhraseSansPreuve> {
  const connus = normaliser(texteNu(options.texteSource ?? ""));
  const sortie: PhraseSansPreuve[] = [];
  const vues = new Set<string>();
  let exempleParTitre = false;
  const blocs = retirerSectionSourcesPlateforme(html).split(
    /(?<=<\/(?:h[1-6]|p|li|td|th|blockquote|div|figcaption|dd|dt)>)|<br\s*\/?>/i,
  );
  for (const bloc of blocs) {
    const texte = sansTextesMaison(texteNu(bloc));
    if (texte === "") continue;
    if (/<h[1-6]\b/i.test(bloc)) exempleParTitre = EXEMPLE_CLAIR.test(normaliser(texte));
    const sourcee = detectHallucinations(bloc).valid.length > 0;
    let exemple = exempleParTitre;
    for (const phrase of splitSentences(texte)) {
      if (EXEMPLE_CLAIR.test(normaliser(phrase))) exemple = true;
      // Une promesse faite au lecteur reste une promesse, même dans un exemple.
      const auLecteur = new RegExp(A_LECTEUR.source).test(normaliser(phrase));
      const genre: GenrePhraseSansPreuve | null =
        estPromesse(phrase) && (!exemple || auLecteur)
          ? "promesse"
          : !exemple && clientAvecResultat(phrase, connus, sourcee)
            ? "client-nomme"
            : null;
      const cle = normaliser(phrase);
      if (genre === null || vues.has(cle)) continue;
      vues.add(cle);
      sortie.push({ phrase: phrase.slice(0, PHRASE_MAX), genre, sourcee });
    }
  }
  return sortie;
}

/** Champs publiés d'une sortie de génération (titre, description, corps, FAQ…), non vides. */
export function champsPubliesDeLaSortie(output: unknown): ReadonlyArray<string> {
  const o = (typeof output === "object" && output !== null ? output : {}) as Record<
    string,
    unknown
  >;
  const expert = o["expertQuote"];
  const faqBrute = o["faqJson"] ?? o["faq"];
  const faq = Array.isArray(faqBrute) ? (faqBrute as unknown[]) : [];
  return [
    ...[
      "title",
      "metaTitle",
      "metaDescription",
      "excerpt",
      "directAnswer",
      "tldr",
      "keyTakeaway",
    ].map((k) => o[k]),
    typeof expert === "object" && expert !== null
      ? (expert as Record<string, unknown>)["text"]
      : undefined,
    o["bodyHtml"],
    ...faq.flatMap((q) => {
      const r = typeof q === "object" && q !== null ? (q as Record<string, unknown>) : {};
      return [r["question"], r["answer"], r["a"]];
    }),
  ].filter((t): t is string => typeof t === "string" && t.trim() !== "");
}

/** Phrases sans preuve de tous les champs publiés, corps compris. */
export function phrasesSansPreuveDeLaSortie(
  output: unknown,
  options: OptionsReleve = {},
): ReadonlyArray<PhraseSansPreuve> {
  const textes = champsPubliesDeLaSortie(output);
  const vues = new Set<string>();
  return textes
    .flatMap((t) => releverPhrasesSansPreuve(t, options))
    .filter((p) => {
      const cle = normaliser(p.phrase);
      if (vues.has(cle)) return false;
      vues.add(cle);
      return true;
    });
}
