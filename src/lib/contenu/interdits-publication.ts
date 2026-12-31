/**
 * Contenu — interdits de publication (doctrine Axion-IA.com), module PUR.
 *
 * Audit blog/RAG du 24/10/2026 : seule la faute « SIREN » bloquait vraiment la
 * publication ; Qualiopi, CPF, « 100 % financé », faux partenariats,
 * « garanti »… ne faisaient que baisser la note, et le titre, la méta, la FAQ,
 * le point clé et l'avis d'expert n'étaient jamais contrôlés.
 *
 * Ce module est la source unique des motifs interdits. Il n'importe ni Prisma
 * ni Next : il tourne dans le conteneur worker comme dans le site, et se teste
 * sans base.
 *
 * Principe : on normalise d'abord le texte (minuscules, accents retirés,
 * espaces insécables, apostrophes et tirets typographiques, balises HTML), puis
 * on applique des motifs écrits en ASCII avec des bornes de mot EXPLICITES.
 * Piège évité : sans le drapeau `u`, `\b` ne voit pas « é » comme une lettre de
 * mot, donc `/\bétude/` ne trouve jamais le mot après une espace.
 */

import { MOTIFS_DOCTRINE } from "./interdits-publication-doctrine";

/** Début de mot : pas de lettre ni de chiffre juste avant (texte normalisé). */
const B = "(?<![a-z0-9])";
/** Fin de mot : pas de lettre ni de chiffre juste après (texte normalisé). */
const E = "(?![a-z0-9])";

/** « ancien prix », « prix barre » (matière) : fautes seulement près d'un montant ou d'un nom de la maison. */
const PRIX_BARRE = String.raw`${B}(?:prix|tarif)s? barre(?:e|s|es)?${E}`;
const ANCIEN_PRIX = String.raw`${B}ancien (?:prix|tarif)${E}(?! (?:de |du |des |d')(?!(?:la |le |l'|les )?(?:axion|notre|nos|nous|journee ia|diagnostic ia))[a-z])`;
/** « prix barre laiton », « prix barre comprise » : la barre de métal, seule lecture innocente. */
const BARRE_MATIERE = String.raw`(?= (?:de |en |d')?(?:laiton|inox|acier|alu(?:minium)?|titane|cuivre|bronze|metal|matiere|comprise?|brute)${E})`;
/**
 * Exige, dans la même phrase ou la voisine, un montant ou la maison. « Reprendre un ancien prix sans le
 * recaler » (devis du lecteur) n'est pas une faute ; « Ancien prix. Désormais 990 €. » en est une.
 */
function avecPrixMaison(motif: string): string {
  const phrase = "(?:[^.!?]|[.!?](?=[a-z0-9])){0,160}";
  const portee = `${phrase}(?:[.!?] ${phrase})?`;
  const montant = String.raw`[0-9] ?(?:€|(?:euros?|eur|ht|ttc)(?![a-z]))|\{\{price:`;
  const repere = `(?:${montant}|${B}(?:notre|nos|axion|journee ia|diagnostic ia))`;
  return `${motif}(?:(?=${portee}${repere})|(?<=${repere}${portee}${motif}))`;
}

export type CodeInterdit =
  | "mention-ia"
  | "depuis-2023"
  | "siren-espace"
  | "qualiopi"
  | "cpf"
  | "financement-100"
  | "financement-public"
  | "numero-legal"
  | "partenariat"
  | "temoignage-axion"
  | "citation-temoin"
  | "stat-axion"
  | "ancrage-local"
  | "promesse-garantie"
  | "faites-le-vous-meme"
  | "etiquette-tpe-pme"
  | "slogan-recopie"
  | "reservation-paiement"
  | "tva-non-facturee"
  | "texte-admin"
  | "frais-deplacement"
  | "prix-barre"
  | "frais-venue"
  | "multiple-garantie"
  | "seuil-garantie-euros"
  | "preuve-sociale-vague"
  | "faux-client"
  | "promesse-conformite"
  | "fausse-equipe-locale"
  | "superlatif-marche"
  | "ancienne-offre"
  | "suppression-postes";

export interface OptionsInterdits {
  /** Contenu d'actualité (RSS) : une citation d'un tiers est permise. */
  readonly actualite: boolean;
  /**
   * `true` seulement quand `OF_PUBLIC_DISCLOSURE_ENABLED === "true"` : OPCO et
   * France Travail peuvent alors être cités. Sinon le contrat légal de
   * `server/qualiopi/config/financing.ts` (points 1 et 2) l'interdit.
   */
  readonly financementPublicAutorise: boolean;
}

export interface InterditDetecte {
  readonly code: CodeInterdit;
  /** Court extrait du texte normalisé autour de la première occurrence. */
  readonly extrait: string;
  readonly occurrences: number;
}

export interface InterditSurface {
  readonly code: CodeInterdit;
  /** Nom du champ de la sortie (titre, metaTitre, faq[3].reponse, corps…). */
  readonly champ: string;
  readonly extrait: string;
}

export interface MotifInterdit {
  readonly code: CodeInterdit;
  readonly re: RegExp;
  /** Condition qui désactive le motif. */
  readonly sauf?: "actualite" | "financement-public-autorise";
  readonly raison: string;
  /** Le motif lit le texte AVEC ses majuscules et accents (noms propres), HTML retiré. */
  readonly surBrut?: boolean;
  /** Une phrase négative (« ne … pas », « aucun », « jamais ») ou une question n'est pas refusée. */
  readonly saufNegation?: "simple" | "avec-sans";
  /** La phrase de l'occurrence doit aussi correspondre à ce motif. */
  readonly exige?: RegExp;
  /** La phrase de l'occurrence qui correspond à ce motif est permise. */
  readonly excuse?: RegExp;
  /** Simple avertissement : absent de `detecterInterdits`, rendu par `detecterAvertissements`. */
  readonly avertissement?: boolean;
}

/**
 * Texte lisible qui garde majuscules et accents : balises retirées, espaces et apostrophes
 * unifiées. Sert aux motifs `surBrut`.
 */
function texteBrut(t: string): string {
  return (t ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&rsquo;|&#8217;|&apos;|&#39;/gi, "'")
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .normalize("NFC")
    .replace(/[\s\u00a0\u202f]+/g, " ");
}

/** Vrai si la phrase qui mène à l'occurrence (occurrence comprise) est négative. */
function estNegative(texte: string, debut: number, trouve: string, avecSans: boolean): boolean {
  // Une négation avant « : » ou « ; » porte sur une autre proposition.
  const avant =
    texte
      .slice(0, debut)
      .split(/[.!?](?![a-z0-9])|[:;]/i)
      .pop() ?? "";
  const phrase = `${avant}${trouve}`.toLowerCase();
  if (/(?<![a-z])(?:ne |n'|pas(?![a-z])|jamais(?![a-z])|aucune?(?![a-z]))/.test(phrase))
    return true;
  return avecSans && /(?<![a-z])sans(?![a-z])/.test(phrase);
}

/** Vrai si la phrase qui suit l'occurrence se termine par « ? ». */
function estQuestion(texte: string, fin: number): boolean {
  return /^(?:[^.!?]|[.!?](?=[a-z0-9]))*\?/i.test(texte.slice(fin));
}

/** La phrase entière qui contient l'occurrence, en minuscules. */
function phraseAutour(texte: string, debut: number, longueur: number): string {
  const avant =
    texte
      .slice(0, debut)
      .split(/[.!?](?![a-z0-9])/i)
      .pop() ?? "";
  const apres = texte.slice(debut + longueur).split(/[.!?](?![a-z0-9])/i)[0] ?? "";
  return `${avant}${texte.slice(debut, debut + longueur)}${apres}`.toLowerCase();
}

/** Occurrences d'un motif, sur le bon texte, négations écartées. */
function occurrencesDe(
  m: MotifInterdit,
  normalise: string,
  brut: string,
): { texte: string; occ: RegExpMatchArray[] } {
  const texte = m.surBrut ? brut : normalise;
  let occ = [...texte.matchAll(m.re)];
  const negation = m.saufNegation;
  if (negation) {
    occ = occ.filter(
      (o) =>
        !estNegative(texte, o.index ?? 0, o[0], negation === "avec-sans") &&
        !estQuestion(texte, (o.index ?? 0) + o[0].length),
    );
  }
  const { exige, excuse } = m;
  if (exige || excuse) {
    occ = occ.filter((o) => {
      const phrase = phraseAutour(texte, o.index ?? 0, o[0].length);
      return (!exige || exige.test(phrase)) && !excuse?.test(phrase);
    });
  }
  return { texte, occ };
}

/**
 * Normalise un texte avant contrôle. L'ordre des étapes compte.
 *  1. retire les balises HTML ; 2. décode quelques entités ; 3. minuscules ;
 *  4. œ/æ/％ ; 5. retire les accents ; 6. retire les caractères invisibles ;
 *  7. apostrophes typographiques → ' ; 8. tirets typographiques → - ;
 *  9. toutes les espaces (insécables comprises) → une espace.
 */
export function normaliserPourControle(t: string): string {
  // Les balises de texte barré deviennent « ~~ » AVANT le retrait du HTML : sinon
  // « <del>1 990 €</del> » se réduit à « 1 990 € » et le prix barré passe inaperçu.
  let s = (t ?? "").replace(
    /<(del|s|strike)(?:\s[^>]{0,200})?>([\s\S]{0,200}?)<\/\1\s*>/gi,
    (_m, _tag: string, dedans: string) => ` ~~${dedans}~~ `,
  );
  s = s.replace(/<[^>]*>/g, " ");
  s = s
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&rsquo;|&#8217;|&apos;|&#39;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/&eacute;/gi, "é")
    .replace(/&egrave;/gi, "è")
    .replace(/&agrave;/gi, "à")
    .replace(/&ccedil;/gi, "ç");
  s = s.toLowerCase();
  s = s.replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/％/g, "%");
  s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  s = s.replace(/[­​-‍⁠﻿]/g, "");
  s = s.replace(/[‘’‚‛′´`ʼ＇]/g, "'");
  s = s.replace(/[‐-―−﹘﹣－]/g, "-");
  s = s.replace(/[  -   　\s]+/g, " ");
  return s;
}

/** Montant en euros (texte normalisé) : « 4 470 € », « 4470 euros », « 4.470 eur ». */
/** Un montant en euros, sauf le seuil de remboursement (10 000 €), seul montant admis dans la règle de remboursement. */
const MONTANT_EUROS_HORS_SEUIL = String.raw`${B}(?!10[ .]?000(?![0-9]))[0-9][0-9 .,]{0,12}(?:€|euros?|eur${E})`;

/**
 * Multiple AUTRE que 3 (texte normalisé) : « 2 fois le prix », « cinq fois le tarif », « x10 », « 10x ».
 * « 3 fois », « trois fois », « x3 », « 3x » sont écartés par la tête négative. Le « N fois » exige
 * un complément de prix pour ne pas prendre « payable en 2 fois » ni « 2 fois par an ».
 */
const MULTIPLE_AUTRE = String.raw`(?:(?:[0-9]+(?:[.,][0-9]+)?|un|deux|quatre|cinq|six|sept|huit|neuf|dix|douze|quinze|vingt|cent) fois (?:le |la |l'|son |sa |votre |vos |notre |leur |du |ce |cet |cette )?(?:prix|tarif|montant|investissement|mise|somme investie|somme|cout|budget)|(?:double|quadruple|quintuple|decuple) (?:du |de |des |de l')?(?:prix|tarif|montant|investissement|mise|somme investie|somme|cout|budget)|(?!300 ?%)(?:[2-9][0-9]{2}|[1-9][0-9]{3}) ?% (?:du |de |des |de l')?(?:prix|tarif|montant|investissement|mise|somme investie|somme|cout|budget)|[x×][0-9]+(?:[.,][0-9]+)?(?![0-9x×])|[0-9]+ ?[x×] (?:le |la |l'|son |sa |votre |vos |notre |leur |du |ce |cet |cette )?(?:prix|tarif|montant|investissement|mise|somme investie|somme|cout|budget))`;

// Motif NDA / certificat suivi d'un numéro (repris de doctrine-check.ts, porté
// sur le texte normalisé).
const NUMERO_LEGAL = String.raw`(?:declaration d['e]? ?activite|certificat|certification qualiopi|qualiopi|${B}nda${E}) ?(?:qualiopi ?)?(?:n[°ºo]|numero|:) ?\d|${B}nda${E} ?\d{3}`;

// Briques de la règle « stat-axion » (texte normalisé). Un « caractère de phrase » n'est jamais une
// fin de phrase (un point collé à une lettre ou un chiffre, « 2.3 » ou « Axion-IA.com », en reste
// un) ; les portées sont bornées à 160 caractères.
const CAR_PHRASE = String.raw`(?:[^.!?]|[.!?](?=[a-z0-9]))`;
const PORTEE = `${CAR_PHRASE}{0,160}`;
const AXION = String.raw`axion-?ia(?:\.com)?`;
/** Nombre présenté comme un résultat (%, fois, heures, points, « 8 sur 10 »), hors durée annoncée. */
const NOMBRE_STAT = String.raw`(?<![0-9.,])(?<!(?:dure|durent|prend|duree de|pendant) )[0-9]{1,6}(?:[.,][0-9]{1,3})? ?(?:%|pour ?cent${E}|(?:fois|heures?|points?)${E}|sur (?:5|10)${E})`;
const NOTE_SUR_5 = String.raw`(?<![0-9.,])[0-5](?:[.,][0-9]{1,2})? ?(?:/|sur )5(?![0-9])`;
/** « nos données », « nos chiffres »… : un corpus maison (hors « mesures de sécurité »). */
const CORPUS_MAISON = String.raw`${B}(?:nos|notre) (?:propres? )?(?:donnees|chiffres?|mesures?(?! de securite)|observations?|retours?|evaluations?|cohortes?|statistiques?|etudes?)${E}`;
const CORPUS_INTERNE = String.raw`${B}(?<!vos )donnees (?:internes|de suivi)${E}`;
const CORPUS_SUIVI = String.raw`${B}(?:(?:nos|notre) (?:propres? )?suivi|(?<!vos )suivi interne)${E}`;
const SELON_AXION = String.raw`${B}(?:(?:selon|d'apres) |etude (?:de |d')(?:l'entreprise )?)${AXION}${E}`;

/** Pourcentage, 100 % exclu (« chiffrées à 100 % » n'est pas une statistique). */
const POURCENT_HORS_100 = String.raw`(?<![0-9.,])(?!100 ?(?:%|pour))[0-9]{1,3}(?:[.,][0-9]{1,3})? ?(?:%|pour ?cent${E})`;
/** `NOMBRE_STAT`, 100 % exclu. */
const NOMBRE_STAT_HORS_100 = String.raw`(?!100 ?(?:%|pour))${NOMBRE_STAT}`;
/** Nombre de statistique : pourcentage, multiplicateur, note sur 5 ou 10, millions, milliards. */
const NOMBRE_DE_STATISTIQUE = String.raw`(?:[0-9] ?(?:%|pour ?cent${E}|x${E}|(?:/|sur )(?:5|10)(?![0-9])|(?:millions?|milliards?)${E})|${B}[x×] ?[0-9])`;
/** Résultat d'un client : un pourcentage ou « 3,5x » (jamais « fois » : « payer en 3 fois »). */
const RESULTAT = String.raw`(?:[0-9] ?%|[0-9] ?x${E})`;
/** Verbes qui annoncent un résultat. */
const VERBE_RESULTAT = String.raw`${B}(?:obtiennent|gagnent|economisent|reduisent|constatent|enregistrent|atteignent|voient|constate une (?:baisse|hausse)|(?<!sur )mesure|observe|releve)${E}`;
const PROCHE = `${CAR_PHRASE}{0,60}`;
const CLIENTS = String.raw`${B}(?:nos clients|que nous (?:animons|formons|accompagnons|realisons))${E}`;
/** Ancre « nos clients » avec un verbe de résultat à proximité, avant ou après. */
const CLIENTS_AVEC_VERBE = `${CLIENTS}(?:(?=${PROCHE}${VERBE_RESULTAT})|(?<=${VERBE_RESULTAT}${PROCHE}${CLIENTS}))`;
const DEUX_A_QUATRE_HEURES = String.raw`${B}(?:2 a 4 heures(?: de travail)? (?:hebdomadaires?|par semaine)|hebdomadaire de 2 a 4 heures)`;
const MOT_DE_GAIN = String.raw`${B}(?:gains?|gagn(?:er|e|ent)|economis(?:er|e|ent)|reductions?|liber(?:er|e|ent))${E}`;
/** Phrase qui cite une source externe : sa statistique n'est pas attribuée à Axion-IA.com. */
const SOURCE_EXTERNE = new RegExp(
  String.raw`${B}(?:france num|insee|dge|bpifrance|bcg|mckinsey|deloitte|gartner|eurostat|ocde|microsoft|g2|syntec|idc|forrester|pwc|kpmg|accenture|capgemini|dares|cnil|commission europeenne|banque de france|medef|cpme|ifop|opinionway|statista|harvard|mit|stanford|openai|anthropic|google|linkedin)${E}`,
);

/** Vrai quand `ancre` et `voisin` sont dans la même phrase, dans un ordre ou dans l'autre. */
function dansLaPhrase(ancre: string, voisin: string): string {
  return `(?=${ancre})(?:(?<=${voisin}${PORTEE})${ancre}|${ancre}(?=${PORTEE}${voisin}))`;
}

/**
 * Élargissement de « stat-axion », livré ÉTEINT (`CONTENU_STAT_AXION_ELARGI`) : la règle est aussi
 * lue au rendu, à la régénération et dans l'audit de la console.
 */
const STAT_AXION_ELARGI = [
  // Note de satisfaction maison sur 5.
  dansLaPhrase(
    NOTE_SUR_5,
    String.raw`${B}(?:(?:nos|notre) ${PORTEE}(?:satisfaction|evalu|note)|(?:satisfaction|evalu[a-z]{0,8}|note[a-z]{0,3}) ${PORTEE}(?:nos|notre|${AXION})${E})`,
  ),
  // Corpus maison ou interne + nombre (100 % exclu ; « suivi » : pourcentage seulement).
  dansLaPhrase(CORPUS_MAISON, NOMBRE_STAT_HORS_100),
  dansLaPhrase(CORPUS_INTERNE, NOMBRE_STAT_HORS_100),
  dansLaPhrase(CORPUS_SUIVI, POURCENT_HORS_100),
  // « Selon Axion-IA », « (source Axion-IA) » + nombre.
  dansLaPhrase(SELON_AXION, NOMBRE_DE_STATISTIQUE),
  dansLaPhrase(
    String.raw`\((?:source ?:? ?)?${AXION}(?:,? 20[0-9]{2})? ?\)`,
    NOMBRE_DE_STATISTIQUE,
  ),
  // Public formé par Axion-IA, en pourcentage.
  String.raw`[0-9] ?% (?:des |de nos )?(?:equipes|participants|stagiaires|apprenants)(?: formee?s)? par ${AXION}${E}`,
  // Cohortes datées.
  String.raw`${B}(?:suivi|cohortes?|evaluations?) (?:post-formation )?20[0-9]{2} ?- ?20[0-9]{2}`,
  // Statistiques maison connues comme inventées (68 % des équipes formées, 89 % avec référent,
  // satisfaction sur 5, 2 à 4 heures par semaine) et résultats chiffrés attribués à nos clients
  // ou à Axion-IA.
  dansLaPhrase(NOTE_SUR_5, String.raw`${B}taux de satisfaction${E}`),
  String.raw`${B}68 ?% des (?:equipes(?: formees)?|entreprises formees)${PORTEE}(?:integr|utilis|adopt)`,
  String.raw`${B}68 ?%${PORTEE}equipes formees`,
  String.raw`${B}taux d.adoption(?: de l.ia)? de 68 ?%`,
  dansLaPhrase(String.raw`${B}89 ?%`, String.raw`${B}(?:champion|referent) (?:ia|interne)${E}`),
  String.raw`${B}ce (?:taux|chiffre) (?:monte|grimpe|atteint|passe) a 89 ?%`,
  dansLaPhrase(String.raw`${B}selon notre experience${E}`, String.raw`[0-9] ?%`),
  dansLaPhrase(DEUX_A_QUATRE_HEURES, MOT_DE_GAIN),
  dansLaPhrase(CLIENTS_AVEC_VERBE, RESULTAT),
  dansLaPhrase(
    String.raw`${B}${AXION} (?:constate|observe|mesure|releve|enregistre)${E}`,
    RESULTAT,
  ),
].join("|");

const RAISON_STAT_AXION =
  "Statistique attribuée à Axion-IA.com (données internes, étude, évaluations, taille d'échantillon) : invérifiable. Citer une source publique ou formuler sans chiffre.";

/** Seconde entrée « stat-axion » : présente seulement quand le réglage est allumé. */
function statAxionElargi(actif: boolean): ReadonlyArray<MotifInterdit> {
  if (!actif) return [];
  return [
    {
      code: "stat-axion",
      re: new RegExp(STAT_AXION_ELARGI, "g"),
      excuse: SOURCE_EXTERNE,
      raison: RAISON_STAT_AXION,
    },
  ];
}

/**
 * Motifs interdits, appliqués au texte passé par `normaliserPourControle`.
 * Toutes les regex ont le drapeau `g` et n'ont pas `u`.
 */
export const MOTIFS_INTERDITS: ReadonlyArray<MotifInterdit> = [
  {
    code: "qualiopi",
    re: new RegExp(String.raw`qualiopi|referentiel national (?:de la )?qualite|${B}rnq${E}`, "g"),
    raison:
      "« Qualiopi » cité dans un contenu généré. Axion-IA.com n'est pas certifiée : aucune mention publique. Retirer le mot.",
  },
  {
    code: "cpf",
    re: new RegExp(
      String.raw`${B}(?:cpf|edof|rncp)${E}|compte personnel (?:de )?formation|mon ?compte ?formation|moncompteformation|repertoire specifique`,
      "g",
    ),
    raison:
      "CPF / Mon Compte Formation / RNCP cité : Axion-IA.com n'a pas cette habilitation. Retirer toute référence.",
  },
  {
    code: "financement-100",
    re: new RegExp(
      String.raw`100 ?% ?(?:finance|pris|prise|rembourse|gratuit)|(?:finance|pris en charge|prise en charge|rembourse)e?s? (?:a |jusqu'a )?100 ?%|jusqu'a 100 ?%|prise?s? en charge (?:integrale|totale|complete|integralement|entierement|totalement)|(?:integralement|entierement|totalement) (?:finance|pris en charge|rembourse|gratuit)|financement (?:automatique|integral|total|garanti)|automatiquement financ|sans (?:avance de frais|reste a charge|rien debourser)|zero reste a charge|reste a charge (?:nul|zero|de 0)|formations? gratuites?|gratuite?s? grace a|ne vous coute(?:ra)? rien`,
      "g",
    ),
    raison:
      "Sur-promesse de financement (100 %, intégral, automatique, gratuit). Formuler « prise en charge possible, selon votre situation » ou ne rien promettre.",
  },
  {
    code: "financement-public",
    re: new RegExp(String.raw`${B}(?:opco|aif|fne)${E}|france travail|pole emploi`, "g"),
    sauf: "financement-public-autorise",
    raison:
      "OPCO / France Travail cités alors que la divulgation publique du financement n'est pas autorisée (OF_PUBLIC_DISCLOSURE_ENABLED).",
  },
  {
    code: "numero-legal",
    re: new RegExp(NUMERO_LEGAL, "g"),
    raison:
      "Numéro légal (NDA / certificat Qualiopi) dans un contenu généré. Ces numéros ne figurent jamais dans le public.",
  },
  {
    code: "partenariat",
    re: new RegExp(
      String.raw`${B}(?:axion-?ia|nous|notre cabinet|notre equipe) (?:sommes|est|avons ete|a ete|etes)(?: [a-z']+){0,3} (?:partenaire|labellise|certifie|agree|accredite|homologue|reference par)|${B}(?:axion-?ia|nous) (?:travaillons|collaborons) en partenariat|${B}(?:nos|notre) (?:partenaires?|partenariats?|labels?|accreditations?)${E}|(?:partenaire|revendeur|integrateur) (?:officiel|certifie|agree|gold|premier|strategique)|en (?:partenariat|collaboration) avec (?:la |le |l'|les )?(?:cci|chambre|pole|universite|metropole|agglomeration|region|prefecture|mairie|ville de|bpifrance|france num)|parmi nos clients|nos clients (?:tels? que|comme|incluent)|ils nous font confiance|activateur france num`,
      "g",
    ),
    raison:
      "Partenariat, label ou client fabriqué. Axion-IA.com n'a aucun partenariat institutionnel ni client nommé public. Retirer la mention.",
  },
  {
    code: "temoignage-axion",
    re: new RegExp(
      String.raw`${B}cas clients?${E}|${B}retours? (?:de nos|d'un de nos) clients|${B}temoignages? (?:client|de nos clients|d'un client)|${B}etude de cas[^.!?]{0,40}${B}(?:axion|notre|nous)|${B}notre cliente?${E}|${B}un de nos clients|${B}une de nos clientes|${B}nos clients ont|${B}accompagnee?s? par (?:axion|nos soins|notre equipe)|${B}(?:grace a|avec) (?:axion-?ia|notre accompagnement|notre audit|notre intervention)[^.!?]{0,80}[0-9]+ ?(?:%|heures?|jours?|euros?|€)`,
      "g",
    ),
    raison:
      "Cas client, témoignage ou résultat chiffré attribué à Axion-IA.com : fausse preuve sociale. Retirer ou passer à un exemple clairement hypothétique.",
  },
  {
    code: "citation-temoin",
    re: new RegExp(
      String.raw`« ?[^»\s]+(?: [^»\s]+){2,}[^»]{0,300}» ?[,-]? ?(?:a |ont )?(?:confie|explique|temoigne|raconte|souligne|precise|indique|declare|ajoute|reconnait|affirme|assure|estime|note|observe)[^.]{0,30}${B}(?:directeur|directrice|dirigeante?|gerante?|responsable|fondat(?:eur|rice)|presidente?|(?:ceo|daf|drh)${E})`,
      "g",
    ),
    sauf: "actualite",
    raison:
      "Citation entre guillemets attribuée à une fonction : risque de faux témoignage. Autorisée seulement dans une actualité sourcée.",
  },
  {
    code: "stat-axion",
    re: new RegExp(
      String.raw`${B}(?:donnees|mesures|chiffres|statistiques?|etude|enquete|barometre|observatoire|analyse)s? (?:internes? )?(?:d'|de |du )?axion-?ia|${B}axion-?ia,? \(?20[0-9]{2}|source ?: ?axion|${B}etude interne|${B}evaluations? 20[0-9]{2}|${B}n ?= ?[0-9]`,
      "g",
    ),
    raison: RAISON_STAT_AXION,
  },
  ...statAxionElargi(process.env.CONTENU_STAT_AXION_ELARGI === "true"),
  {
    code: "ancrage-local",
    re: new RegExp(
      String.raw`${B}axion-?ia[^.!?]{0,40}(?:base|situe|implante|installe)e?s? (?:a|en|au|dans)(?![a-z])`,
      "g",
    ),
    raison:
      "Ancrage local d'Axion-IA.com (« basée à… ») interdit : Axion-IA.com intervient partout en France.",
  },
  {
    code: "promesse-garantie",
    re: new RegExp(
      String.raw`${B}gains? garanti(?:e|s|es)?${E}|aucun gain (?:n'est )?garanti|aucun (?:resultat|gain|succes) (?:n'est )?garanti|${B}(?:resultats?|roi|retour sur investissement|economies?|rentabilite|succes|reussite|chiffre d'affaires|satisfaction) (?:est |sont |reste )?garanti(?:e|s|es)?${E}|${B}garantie?s? (?:de |des |du )?(?:gain|resultat|roi|economie|succes|reussite)|${B}nous (?:vous )?garantissons|${B}axion-?ia (?:vous )?garantit|garantie de (?:resultat|reussite|satisfaction)|${B}sans (?:aucun )?risque|zero risque|satisfait ou rembourse`,
      "g",
    ),
    raison:
      "Promesse de résultat (« garanti », « sans risque »). Aucune promesse de gain ou de résultat. « Garantir la conformité » reste permis.",
  },
  {
    code: "faites-le-vous-meme",
    re: new RegExp(
      String.raw`${B}faites-? ?le-? ?(?:vous-? ?memes?|seule?s?)${E}|${B}faire (?:vous|soi)-? ?meme|do it yourself|${B}diy${E}`,
      "g",
    ),
    raison: "« Faites-le vous-même » est interdit : Axion-IA.com s'occupe de tout.",
  },
  {
    code: "etiquette-tpe-pme",
    // Décision du 08/11/2026 : « TPE et PME » est AUTORISÉ dans le texte ; seule l'étiquette
    // collée « TPE/PME » (barre oblique ou tiret, espaces compris) est interdite.
    // Deux exceptions, qui ne sont pas notre texte : l'adresse d'une page (« …-tpe-pme-… ») et
    // le titre officiel du baromètre France Num 2026 (« quatre TPE-PME sur dix »).
    re: new RegExp(
      String.raw`(?<![a-z0-9]-)(?<!quatre )${B}tpe ?[/-] ?pme${E}(?!-[a-z0-9])|(?<=quatre )tpe ?[/-] ?pme${E}(?! sur dix)`,
      "g",
    ),
    raison:
      "L'étiquette « TPE/PME » est interdite : écrire « PME » dans un titre, « TPE et PME » dans le texte.",
  },
  {
    code: "slogan-recopie",
    re: new RegExp(
      String.raw`entendez parler (?:de l'ia|d'ia|d'intelligence artificielle) (?:de )?partout|par ou commencer[^.!?]{0,30}nous,? si(?![a-z])|(?<![a-z])nous,? si ?[.!]`,
      "g",
    ),
    raison: "Slogan de positionnement recopié tel quel : le faire sentir sans le réciter.",
  },
  {
    code: "reservation-paiement",
    re: new RegExp(
      String.raw`paiement en ligne|payez en ligne|ajoutez au panier|commandez en ligne|reservez (?:directement )?(?:en ligne|votre creneau)|calendly`,
      "g",
    ),
    raison: "Réservation ou paiement en ligne : fonction qui n'existe pas sur le site.",
  },
  {
    code: "tva-non-facturee",
    re: new RegExp(
      String.raw`sans tva|tva non applicable|exoneree?s? de (?:la )?tva|franchise en base|293 ?b(?![a-z])|net de tva`,
      "g",
    ),
    raison: "Axion-IA.com facture la TVA : aucune mention de franchise ou d'exonération.",
  },
  {
    code: "texte-admin",
    re: new RegExp(String.raw`section indisponible|re-?generation recommandee|lorem ipsum`, "g"),
    raison: "Texte d'administration ou de remplissage resté dans le contenu.",
  },
  {
    code: "frais-deplacement",
    // Règle du dirigeant : jamais de frais de déplacement, d'hébergement ni de repas dans un
    // contenu (ni inclus, ni offerts, ni sur devis). Seule formule permise : « dans vos locaux,
    // partout en France ». « hébergement » seul n'est PAS interdit (hébergement des données,
    // d'un site) : on vise un frais, un statut (inclus, offert, gratuit, pris en charge…) ou
    // l'association à un repas / déplacement. Faux positif assumé : « l'hébergement est inclus
    // dans l'abonnement » et les contenus hôtellerie-restauration (« repas offerts aux clients »)
    // : règle absolue du dirigeant, envoi en relecture. Bornes de mot : « déplacer », « repasser »,
    // « repartir » ne déclenchent rien.
    re: new RegExp(
      String.raw`${B}frais (?:de |d'|des |pour (?:le |les )?)?(?:deplacements?|hebergements?|repas|restauration|transports?|voyages?|bouche|sejours?)${E}|${B}frais kilometriques (?:sont |est )?(?:inclus|offerts?|compris|gratuits?|pris en charge|factures?)${E}|${B}(?:deplacements?|hebergements?|repas(?: du midi| du soir)?|dejeuners?|diners?|nuitees?)(?: du formateur| de notre formateur| des formateurs?| de l'intervenant)?(?: et| ou|,)? (?:les |le |l')?(?:(?:deplacements?|hebergements?|repas|dejeuners?|diners?|nuitees?)${E}|(?:sont |est )?(?:inclus|incluse|incluses|offert|offerte|offertes|offerts|gratuits?|gratuite?s?|compris|comprise|comprises|pris en charge|prises? en charge|factures?|facturee?s?|a (?:votre|notre) charge|sur devis|en sus|en supplement)${E})|${B}(?:deplacements?|hebergements?|repas) (?:du|des|de notre|de l') ?(?:formateurs?|intervenants?|consultants?)${E}|${B}(?:prenons|prend|prenez|assumons|offrons|incluons) (?:en charge )?(?:le |les |l')?(?:deplacements?|hebergements?|repas)${E}|${B}(?:nous )?nous deplacons? (?:gratuitement|sans frais|sans supplement)|${B}(?:nous |axion-?ia )?(?:nous )?deplacons?(?: et|,) ?[^.!?]{0,40}(?:frais|supplement)`,
      "g",
    ),
    raison:
      "Frais de déplacement, d'hébergement ou de repas évoqués (inclus, offerts, sur devis…) : interdit. Seule formule permise : « dans vos locaux, partout en France ».",
  },
  {
    code: "prix-barre",
    re: new RegExp(
      String.raw`${PRIX_BARRE}(?!${BARRE_MATIERE})|${avecPrixMaison(PRIX_BARRE + BARRE_MATIERE)}|${avecPrixMaison(ANCIEN_PRIX)}|${B}anciennement [0-9][0-9 ]*(?:€|euros?)|${B}au lieu de (?:payer )?[0-9][0-9 ]*(?:€|euros?|eur${E})|~~[^~]{0,40}[0-9][^~]{0,25}(?:€|euros?|eur${E})[^~]{0,15}~~|${B}(?:prix|tarif) (?:normal|habituel|habituellement constate)${E} ?:? ?[0-9][0-9 ]*(?:€|euros?|eur${E})`,
      "g",
    ),
    raison:
      "Prix barré ou ancien prix : le tarif s'affiche seul (1 490 € HT), sans prix barré ni ancien prix.",
  },
  {
    code: "frais-venue",
    // Barrière de code (lot « équipe éditoriale », PR 1) : aucun texte publié ne parle de
    // déplacement, d'hébergement ni de repas FACTURÉS, pris en charge, inclus ou offerts.
    // Le motif exige un contexte de facturation / prise en charge : « le déplacement d'une
    // tâche », « un repas d'équipe », « déplacer un rendez-vous » ne bloquent pas. « hébergement »
    // seul n'est pas visé (hébergement de données) : il faut qu'il soit relié au formateur, à un
    // repas, à un déplacement ou à un « frais ».
    re: new RegExp(
      String.raw`${B}frais (?:de |d'|des )?(?:deplacements?|hebergements?|repas|restauration|transports?|voyages?|sejours?|bouche|trajets?)${E}|${B}(?:deplacements?|repas|dejeuners?|diners?|nuitees?|hebergements? (?:du|des|de notre|de l') ?(?:formateurs?|intervenants?|consultants?|equipes?))(?: [a-z']+){0,4} (?:inclus|incluse|incluses|inclut|offert|offerte|offertes|offerts|gratuits?|gratuite?s?|compris(?! dans le temps| entre)|comprise|comprises|pris en charge|prise en charge|prises en charge|(?:est|sont|sera|seront|restent?) (?:re)?facturee?s?|(?:re)?facturee?|en sus|en supplement|sur devis|a (?:votre|notre|la) charge|avec supplement)${E}|${B}(?:deplacements|hebergements|nuitees) (?:re)?factures${E}|${B}prises? en charge (?:du|des|de) ?(?:frais de )?(?:deplacements?|trajets?|nuitees?)${E}|${B}(?:nous|axion-?ia) (?:nous )?(?:prenons|prend|assumons|assurons|offrons|incluons|facturons|refacturons|remboursons)(?: [a-z']+){0,2} (?:en charge )?(?:les |le |la |l'|vos |votre |nos |notre )?(?:frais )?(?:de |des |d')?(?:deplacements?|trajets?|repas|nuitees?|dejeuners?|diners?|hebergements? (?:du|des) (?:formateurs?|intervenants?))${E}|${B}se deplacent? (?:gratuitement|sans frais)${E}`,
      "g",
    ),
    raison:
      "Déplacement, hébergement ou repas évoqués comme facturés, inclus, offerts ou pris en charge : interdit. Seule formule permise : « dans vos locaux, partout en France ».",
  },
  {
    code: "multiple-garantie",
    // Le remboursement est un montant fixe (10 000 € HT de gains par an), jamais un multiple du prix.
    // Tout multiple (2 fois, 3 fois, x10, 10x, double, 300 %…) à portée d'un mot de garantie ou de
    // remboursement bloque.
    re: new RegExp(
      String.raw`${B}(?:garantie?s?|garantit|garantissons|garantissez)${E}[^.!?;]{0,90}${B}${MULTIPLE_AUTRE}|${B}rembours\w*(?=[^.!?;]{0,90}(?:gains?|identifie))[^.!?;]{0,90}${B}${MULTIPLE_AUTRE}|${B}${MULTIPLE_AUTRE}[^.!?;]{0,90}${B}(?:garantie?s?|garantit|garantissons|garantissez)${E}`,
      "g",
    ),
    raison:
      "Multiple du prix présenté comme règle de remboursement : interdit (la règle est un seuil fixe de gains). Reprendre la formule exacte du site.",
  },
  {
    code: "seuil-garantie-euros",
    // Un montant en euros présenté comme seuil du remboursement : seul le seuil de la règle unique
    // (10 000 €, `SEUIL_REMBOURSEMENT_EUR`) est admis, tout autre est bloqué. Hors contexte de gains identifiés (garantie décennale,
    // seuil de rentabilité, prêt…), rien ne bloque.
    re: new RegExp(
      String.raw`${B}seuils? (?:de |d')?(?:la )?garantie(?: [a-z']+){0,3}(?: ?:)? (?:(?:de|a|d') ?)?${MONTANT_EUROS_HORS_SEUIL}|${B}garantie(?: [a-z']+){0,5}(?: ?: ?| (?:de|a|d'|jusqu'a|des|au-dela de|superieurs? a|inferieurs? a|atteignent|depassent) )${MONTANT_EUROS_HORS_SEUIL}(?=[^.!?;]{0,40}(?:gains?|identifie))|${B}garantie(?=[^.!?;]{0,60}(?:gains?|identifie|fois le))[^.!?;]{0,60}${B}(?:soit|ce qui fait|correspond a|equivaut a|equivalent a)(?: environ)? ${MONTANT_EUROS_HORS_SEUIL}|${B}garantie(?=[^.!?;]{0,80}gains?)[^.!?;]{0,80}(?:inferieurs?|moins|sous|atteign\w*|depass\w*)(?: [a-z']+){0,3} ${MONTANT_EUROS_HORS_SEUIL}|${B}rembours\w*(?=[^.!?;]{0,60}(?:gains?|identifie))[^.!?;]{0,80}(?:inferieurs?|moins|sous|atteign\w*|depass\w*)(?: [a-z']+){0,3} ${MONTANT_EUROS_HORS_SEUIL}|${MONTANT_EUROS_HORS_SEUIL} (?:de|en) (?:gains?|economies) identifies?[^.!?;]{0,40}garanti\w*`,
      "g",
    ),
    raison:
      "Montant en euros présenté comme seuil de remboursement, autre que celui de la règle unique : interdit. Reprendre la phrase de `REGLE_REMBOURSEMENT` (journee-ia-commun.ts).",
  },
  {
    code: "preuve-sociale-vague",
    re: new RegExp(
      String.raw`${B}nos retours? (?:de )?terrain${E}|${B}retours? (?:de )?terrain (?:d'|de )?(?:axion|nos|notre)|${B}retours? (?:de )?terrain d'une? (?:pme|tpe|entreprise|societe|cabinet|agence|commerce)${E}|${B}d'apres nos (?:clients?|retours?|observations?|experiences?)${E}|${B}selon nos (?:clients?|retours?)${E}|${B}nos clients (?:nous )?(?:disent|confient|rapportent|racontent|expliquent|temoignent|constatent|apprecient|remercient|sont unanimes|ont constate|ont observe)${E}|${B}nos clients nous ont (?:dit|confie|rapporte|raconte|explique)${E}`,
      "g",
    ),
    raison:
      "Preuve sociale invérifiable (« nos retours terrain », « d'après nos clients ») : aucun client ni retour public. Retirer, ou citer une source publique.",
  },
];

/**
 * Motif d'un code, SANS état (sans drapeau `g`), à appliquer à un texte DÉJÀ normalisé par
 * `normaliserPourControle`. Pour les lecteurs qui ont leur propre structure (ex. la fiche
 * Journée IA) et ne doivent pas dupliquer les motifs. Lève si le code n'a pas de motif.
 */
export function motifInterdit(code: CodeInterdit): RegExp {
  const m = TOUS_MOTIFS().find((x) => x.code === code);
  if (!m) throw new Error(`aucun motif pour le code d'interdit « ${code} »`);
  // « stat-axion » élargi tient en deux entrées : le motif rendu réunit les deux (sans `excuse`).
  const source =
    code === "stat-axion"
      ? TOUS_MOTIFS()
          .filter((x) => x.code === code)
          .map((x) => x.re.source)
          .join("|")
      : m.re.source;
  return new RegExp(source, m.re.flags.replace("g", ""));
}

/** Raison lisible d'un code (journaux, rapports). */
export function raisonInterdit(code: CodeInterdit | "ancien-slogan"): string {
  if (code === "ancien-slogan") return MOTIFS_ANCIENS_SLOGANS_GENERATION[0]!.raison;
  return TOUS_MOTIFS().find((m) => m.code === code)?.raison ?? code;
}

function motifActif(m: MotifInterdit, opts: OptionsInterdits): boolean {
  if (m.sauf === "actualite") return !opts.actualite;
  if (m.sauf === "financement-public-autorise") return !opts.financementPublicAutorise;
  return true;
}

function extraitAutour(texte: string, debut: number, longueur: number): string {
  const de = Math.max(0, debut - 25);
  const a = Math.min(texte.length, debut + longueur + 25);
  return texte.slice(de, a).trim();
}

/**
 * Cherche les interdits dans un texte (brut : il est normalisé ici).
 * Renvoie un élément par code trouvé, avec le nombre d'occurrences.
 */
export function detecterInterdits(texte: string, opts: OptionsInterdits): InterditDetecte[] {
  return detecter(texte, opts, false);
}

/** Constats notés qui ne retiennent rien (motifs `avertissement`). */
export function detecterAvertissements(texte: string, opts: OptionsInterdits): InterditDetecte[] {
  return detecter(texte, opts, true);
}

function detecter(
  texte: string,
  opts: OptionsInterdits,
  avertissements: boolean,
): InterditDetecte[] {
  const normalise = normaliserPourControle(texte);
  if (!normalise) return [];
  const trouves: InterditDetecte[] = [];
  const brut = texteBrut(texte);
  for (const m of TOUS_MOTIFS()) {
    if ((m.avertissement === true) !== avertissements) continue;
    if (!motifActif(m, opts)) continue;
    // Seconde entrée « stat-axion » : un seul constat par code.
    if (m.code === "stat-axion" && trouves.some((t) => t.code === m.code)) continue;
    const { texte: lu, occ } = occurrencesDe(m, normalise, brut);
    if (occ.length === 0) continue;
    const premiere = occ[0]!;
    trouves.push({
      code: m.code,
      extrait: extraitAutour(lu, premiere.index ?? 0, premiere[0].length),
      occurrences: occ.length,
    });
  }
  return trouves;
}

/**
 * Même contrôle sur chaque champ d'une sortie (titre, méta, FAQ, point clé,
 * avis d'expert, corps…). Un champ vide ou absent est ignoré.
 */
export function detecterInterditsSurface(
  champs: Record<string, string | undefined>,
  opts: OptionsInterdits,
): InterditSurface[] {
  const out: InterditSurface[] = [];
  for (const [champ, valeur] of Object.entries(champs)) {
    if (!valeur) continue;
    for (const d of detecterInterdits(valeur, opts)) {
      out.push({ code: d.code, champ, extrait: d.extrait });
    }
  }
  return out;
}

/**
 * Liste commune pour les DÉRIVÉS (vidéo, épingle, image, pages collaborateurs). `exclure` : les
 * codes que le garde juge lui-même avec sa propre règle (Qualiopi ou financement selon les
 * réglages). Rend le premier interdit restant, sinon un ancien slogan, sinon `null`.
 */
export function premierInterditDerive(
  texte: string,
  exclure: ReadonlyArray<CodeInterdit> = [],
  financementPublicAutorise = false,
): InterditDetecte | InterditAncienSlogan | null {
  return (
    detecterInterdits(texte, { actualite: false, financementPublicAutorise }).find(
      (d) => !exclure.includes(d.code),
    ) ??
    // Un dérivé est toujours un contenu neuf : les anciens slogans y sont refusés.
    detecterAnciensSlogans(texte)[0] ??
    null
  );
}

/** Motifs de base + motifs de doctrine (fichier séparé). */
function TOUS_MOTIFS(): ReadonlyArray<MotifInterdit> {
  return [...MOTIFS_INTERDITS, ...MOTIFS_DOCTRINE];
}

/**
 * Anciens slogans retirés : interdits UNIQUEMENT à la création d'un contenu NEUF.
 *
 * Décision de Will : les articles déjà publiés ne sont ni modifiés, ni re-contrôlés, ni signalés,
 * ni dépubliés pour ces expressions, y compris lors de leur mise à jour. Cette liste est donc
 * volontairement HORS de `MOTIFS_INTERDITS` et de `TOUS_MOTIFS` : l'audit du blog existant, la file
 * de mise à jour, le crible du stock, la console, les barrières de publication et le garde-fou du
 * chatbot ne la lisent jamais. Seuls l'appellent : le chemin de création du worker de génération,
 * les gardes des dérivés (`premierInterditDerive`), et le geste manuel « remplacer un passage » de
 * la console (SLOG-8), qui refuse un ancien slogan absent du champ avant la correction.
 */
export interface MotifAncienSlogan {
  readonly code: "ancien-slogan";
  readonly re: RegExp;
  readonly raison: string;
}

export const MOTIFS_ANCIENS_SLOGANS_GENERATION: ReadonlyArray<MotifAncienSlogan> = [
  {
    code: "ancien-slogan",
    re: new RegExp(
      String.raw`${B}l'ia prepare,? ?(?:et )?vous validez|${B}ai prepares,? ?(?:and )?you validate|${B}partenaire ia de bout en bout|${B}end[- ]to[- ]end ai partner|${B}cabinet ia operationnel|${B}operational ai firm|${B}de l'idee a l'impact|${B}un seul partenaire ia${E}`,
      "g",
    ),
    raison:
      "Ancien slogan retiré (positionnement abandonné) : ne pas le reprendre dans un nouveau contenu.",
  },
];

export type InterditAncienSlogan = Omit<InterditDetecte, "code"> & {
  readonly code: "ancien-slogan";
};

/** Cherche les anciens slogans dans un texte brut (normalisé ici). Un élément par occurrence trouvée. */
export function detecterAnciensSlogans(texte: string): InterditAncienSlogan[] {
  const normalise = normaliserPourControle(texte);
  if (!normalise) return [];
  const trouves: InterditAncienSlogan[] = [];
  for (const m of MOTIFS_ANCIENS_SLOGANS_GENERATION) {
    const occ = [...normalise.matchAll(m.re)];
    if (occ.length === 0) continue;
    const premiere = occ[0]!;
    trouves.push({
      code: m.code,
      extrait: extraitAutour(normalise, premiere.index ?? 0, premiere[0].length),
      occurrences: occ.length,
    });
  }
  return trouves;
}
