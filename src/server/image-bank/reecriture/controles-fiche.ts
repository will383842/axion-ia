// G9-11, plan §2 et §8 : les contrôles PAR SCRIPT d'une fiche réécrite (0 $).
//
// Ils passent avant les agents de contrôle. Chaque manquement porte le numéro du
// critère de la grille (`grille.ts`) : c'est la liste exacte renvoyée au rédacteur.
//
// Critère 7 : les interdits communs de la galerie (`../utils/forbidden-claims`) sont
// importés tels quels et appliqués à chaque champ ; les règles d'ici les durcissent.

import {
  estFicheGrenoble,
  extraitRefuseImage,
  forbiddenClaimsFor,
} from "../utils/forbidden-claims";
import { FORBIDDEN_PRODUCTION_MENTION } from "../utils/production-mention";
import type { Module } from "../taxonomy";

import {
  LIENS,
  LIENS_SERVICE_PAR_MODULE,
  OFFRES,
  estLienAutorise,
  lienVille,
  type OffreId,
} from "./faits-autorises";
import { jargonNonTolere, trouverJargon } from "./jargon";
import { PROCESSUS_IDS, type ProcessusId } from "./processus";

export type Profil = "TPE" | "PME" | "ETI";

export interface QuestionReponse {
  question: string;
  reponse: string;
}

/** Les champs qu'une fiche réécrite propose. `embeddedText` et le slug n'en font pas partie. */
export interface FicheReecrite {
  title: string;
  alt: string;
  caption: string;
  description: string;
  aiSummary: string;
  metaTitle: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  embedTitle: string;
  keywordsPrimary: string;
  keywordsSecondary: string[];
  faq: QuestionReponse[];
  liens: string[];
  angle: {
    profil: Profil;
    situation: string;
    secteur: string;
    /** Le ou les processus de l'entreprise que l'image évoque. */
    processus: ProcessusId[];
    /** L'offre liée à ces processus. */
    offre: OffreId;
  };
}

export interface ContexteFiche {
  slug: string;
  module: Module;
  /** Slug de la ville de l'image, le cas échéant. */
  villeSlug: string | null;
  /** Texte lu dans l'image, s'il est connu. */
  texteImage?: string;
  /** Textes qui ne sont pas des fiches (le hub) : la limite de 20 mots ne s'y applique pas. */
  phrasesLibres?: boolean;
}

/** Logo, icône ou favicon : angle « marque », sans question de problème de dirigeant. */
export function estImageDeMarque({
  slug,
  module,
}: Pick<ContexteFiche, "slug" | "module">): boolean {
  return module === "logo" || /^(?:axion-ia-)?(?:logo|favicon|icone)(?:-|$)/.test(slug);
}

export interface Manquement {
  critere: number;
  champ: string;
  message: string;
  extrait?: string;
  /** `false` : avertissement, signalé sans refuser. Absent : bloquant. */
  bloquant?: false;
}

/** Un reproche non classé est bloquant. */
export const estBloquant = (reproche: { bloquant?: boolean }): boolean =>
  reproche.bloquant !== false;

const CHAMPS_COURTS = [
  "title",
  "alt",
  "caption",
  "aiSummary",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "embedTitle",
] as const;

const CHAMPS_TITRE = new Set(["title", "metaTitle", "ogTitle", "embedTitle"]);

/** Les seuls chiffres qu'un texte peut porter : un fait de l'offre et un nom officiel. */
const CHIFFRES_AUTORISES = /\b2 à 250 salariés\b|\b1[\s-]to[\s-]1\b/gi;

/** La licence des images, et seulement cette chaîne exacte (casse et version comprises). */
const LICENCE_EXACTE = /(?<![\p{L}\p{N}])CC BY 4\.0(?![\p{L}\p{N}]|[.,]\p{N})/gu;

const MESSAGE_SIGNE_EURO =
  "symbole « € » interdit : pour un signe visible dans l'image, écrivez « signe euro »";

const LIEN_DANS_TEXTE =
  /https?:\/\/[^\s)»]+|(?<![\p{L}\p{N}])\/(?:fr|en|appel)(?![\p{L}])[^\s),;»]*/gu;

const NOMBRE_EN_LETTRES =
  "(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|cents|mille)";

const VALEURS: Readonly<Record<string, number>> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
  vingt: 20,
  vingts: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
  cent: 100,
  cents: 100,
  mille: 1000,
};

/** Un nombre en lettres, composés compris (« soixante-huit », « vingt et un »). */
const NOMBRE_COMPOSE = new RegExp(
  `(?<![\\p{L}\\p{N}-])${NOMBRE_EN_LETTRES}(?:(?:-|[\\s-]et[\\s-])(?:${NOMBRE_EN_LETTRES}|onze|une?|vingts))*(?![\\p{L}\\p{N}-])`,
  "giu",
);

function valeurDe(nombre: string): number {
  const parts = nombre
    .toLowerCase()
    .split(/[\s-]+/)
    .filter((p) => p !== "et");
  return parts.reduce(
    (total, p, i) =>
      // « quatre-vingt » : le 4 déjà compté devient 80.
      total + (p.startsWith("vingt") && parts[i - 1] === "quatre" ? 76 : (VALEURS[p] ?? 0)),
    0,
  );
}

/** Les champs de phrases : 20 mots au plus (avec les réponses de la FAQ). */
const CHAMPS_A_PHRASES = [
  "description",
  "aiSummary",
  "caption",
  "metaDescription",
  "ogDescription",
] as const;
export const MOTS_PAR_PHRASE = 20;
/** Au-delà de 20 mots : avertissement ; au-delà de 30 : refus. */
export const MOTS_PAR_PHRASE_MAX = 30;

/** La ponctuation isolée (« : », « ; ») n'est pas un mot. */
const motsDePhrase = (phrase: string): number =>
  phrase.split(" ").filter((m) => /[\p{L}\p{N}]/u.test(m)).length;

/** Les mots seuls, en minuscules, bornés par des espaces. */
const motsSeuls = (texte: string): string =>
  ` ${normaliser(texte)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ")} `;

/** Motif borné par des non-lettres : `\b` ignore les lettres accentuées. */
function motif(...sources: string[]): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${sources.join("|")})(?![\\p{L}\\p{N}])`, "iu");
}

const VERBES_DE_GAIN =
  "(?:gagner|r[ée]duire|doubler|tripler|augmenter|diviser|multiplier|[ée]conomiser|booster)";
const ADVERBE = "(?:(?:enfin|vraiment|aussi|ainsi|forc[ée]ment)\\s+)?";

// Critère 3 : « se former à l'IA » ou « un outil comme ChatGPT » restent acceptés ;
// seul le procédé de l'image est refusé.
const NOM_IMAGE =
  "(?:images?|illustrations?|visuels?|banni[èe]res?|sch[ée]mas?|photos?|affiches?|infographies?|dessins?)";
const FABRIQUE =
  "(?:générée?|créée?|réalisée?|produite?|dessinée?|conçue?|fabriquée?|imaginée?|composée?|illustrée?)s?";
const PAR_AVEC = "(?:par|avec|via|grâce\\s+à|à\\s+l'aide\\s+d[e']|au\\s+moyen\\s+d[e'])";
const OUTIL_IA = "(?:(?:une?\\s+|l'\\s*)?(?:IA|intelligence\\s+artificielle)|ChatGPT|Midjourney)";

// Critère 4 : le mot appliqué à Axion-IA ou à Williams, pas au public visé.
const NOUS = "(?<!(?:avec|chez|pour|grâce à)\\s)(?:Axion[\\s-]?IA|Williams(?:\\s+Jullin)?)";
const LIAISON =
  "(?:\\s*[,:—–(|-]\\s*(?:c'est\\s+)?|\\s+(?:est|reste)\\s+(?:avant\\s+tout\\s+)?|\\s+)";
const SOLO =
  "(?:(?:une?|votre)\\s+)?(?:(?:consultante?|formateur|formatrice|experte?|prestataire)\\s+(?:(?:en\\s+)?IA\\s+)?)?(?:free[\\s-]?lance|ind[ée]pendante?)";

/** « ne », « ne le », « ne l' » ou « n'en » devant le verbe. */
const NE_PRONOM = "(?:ne\\s+(?:(?:le|la|les)\\s+|l')?|n'en\\s+)";

interface Regle {
  critere: number;
  message: string;
  regex: RegExp;
  bloquant?: false;
}

const REGLES: ReadonlyArray<Regle> = [
  {
    critere: 1,
    message: "montant 490, interdit sous toutes ses formes",
    regex: /4\s?9\s?0|quatre[\s-]cent[\s-]quatre[\s-]vingt[\s-]dix/i,
  },
  {
    critere: 2,
    message: "promesse de résultat",
    regex: motif(
      "(?:fai\\p{L}*\\s+exploser|explosez)",
      `vous\\s+${ADVERBE}(?:gagnerez|r[ée]duirez|doublerez|triplerez|augmenterez|diviserez|multiplierez|[ée]conomiserez|boosterez)`,
      `vous\\s+allez\\s+${ADVERBE}${VERBES_DE_GAIN}`,
      "(?:boostez|divisez|doublez|triplez|multipliez)\\s+(?:vos|votre)",
      "(?:r[ée]sultats?|succ[èe]s|r[ée]ussite|gains?|rentabilit[ée])\\s+(?:(?:est|sont)\\s+)?assur[ée]e?s?",
    ),
  },
  { critere: 1, message: "chiffre, montant ou pourcentage", regex: /\d|[€%$]/ },
  {
    critere: 1,
    message: "montant ou chiffre de résultat écrit en lettres",
    regex: motif(
      // « un symbole euro » décrit un signe visible ; un montant reste refusé.
      "(?<!(?:symbole|signe)s?\\s+(?:(?:de\\s+l'|d'|en\\s+)\\s*)?)euros?",
      "pour[\\s-]cent",
      `${NOMBRE_EN_LETTRES}\\s+(?:secondes?|minutes?|heures?|jours?|semaines?|mois|ans|années?|fois)`,
      "(?:doubler|doublez|doublé|tripler|triplez|triplé|décupl\\p{L}*)",
      "divis\\p{L}*\\s+par",
      "la\\s+moitié\\s+(?:du|de|des)",
      "en\\s+quelques\\s+(?:secondes|minutes)",
    ),
  },
  {
    critere: 2,
    message: "garantie ou absence de risque",
    regex: motif(
      "garant(?!ies?\\s+(?:d[ée]cennale|biennale))\\p{L}*",
      "sans\\s+(?:aucun\\s+)?risques?",
      "z[ée]ro\\s+risque",
      "rembours(?!ements?\\s+(?:de|des)\\s+(?:notes\\s+de\\s+)?frais)\\p{L}*",
    ),
  },
  {
    critere: 2,
    message: "superlatif ou classement",
    regex: motif(
      "(?:le|la|les)\\s+meilleure?s?",
      "(?:le|la|les)\\s+plus\\s+(?:performant|rapide|efficace|fiable|innovant|puissant|complet|avancé|reconnu|populaire|intelligent)\\p{L}*",
      "num[ée]ro\\s+un",
      "n\\s*[°º]\\s*(?:1|un)",
      "leaders?",
      "incontournables?",
      "r[ée]volutionnaires?",
      "imbattables?",
      "unique\\s+(?:en\\s+france|sur\\s+le\\s+march[ée])",
    ),
  },
  {
    critere: 2,
    message: "urgence ou rareté",
    regex: motif(
      "derni[èe]res?\\s+places?(?!\\s+de\\s+(?:parking|stationnement))",
      "places?\\s+limit[ée]e?s?",
      "(?:offre|durée)\\s+limit[ée]e",
      "plus\\s+que\\s+quelques",
      "d[ée]p[êe]chez[\\s-]vous",
      "n['’]attendez\\s+plus",
      "ne\\s+manquez\\s+pas",
      "avant\\s+qu['’]il\\s+ne\\s+soit\\s+trop\\s+tard",
    ),
  },
  {
    critere: 3,
    message: "mention du procédé de création de l'image",
    regex: FORBIDDEN_PRODUCTION_MENTION,
  },
  {
    critere: 3,
    message: "mention du procédé de création de l'image",
    regex: motif(
      `${FABRIQUE}\\s+${PAR_AVEC}\\s*${OUTIL_IA}`,
      // « fait » est aussi un verbe (« ce que vous faites avec l'IA ») : nom d'image exigé.
      `${NOM_IMAGE}(?:\\s+(?:a\\s+été|ont\\s+été|est|sont))?\\s+faite?s?\\s+${PAR_AVEC}\\s*${OUTIL_IA}`,
      `${NOM_IMAGE}\\s+(?:par|à\\s+l'aide\\s+d[e']|au\\s+moyen\\s+d[e'])\\s*${OUTIL_IA}`,
      "image\\s+de\\s+synth[èe]se",
      `${NOM_IMAGE}\\s+(?:IA|ChatGPT|Midjourney)`,
    ),
  },
  { critere: 4, message: "mot « cabinet »", regex: motif("cabinets?") },
  {
    critere: 4,
    message: "Axion-IA.com est une société française",
    regex: motif("oü", "estoni\\p{L}*"),
  },
  {
    critere: 4,
    message: "Axion-IA.com n'est ni un freelance ni un indépendant",
    regex: motif(`${NOUS}${LIAISON}${SOLO}`),
  },
  {
    critere: 4,
    message: "nombre de consultants ou d'effectif",
    regex: motif(`${NOMBRE_EN_LETTRES}\\s+consultante?s?`, `équipe\\s+de\\s+${NOMBRE_EN_LETTRES}`),
  },
  {
    critere: 5,
    message: "frais de déplacement",
    regex: motif(
      "frais\\s+de\\s+d[ée]placements?",
      "d[ée]placements?\\s+(?:offerts?|gratuits?|inclus)",
    ),
  },
  {
    critere: 6,
    message: "témoignage ou preuve sociale",
    regex: motif(
      "t[ée]moign\\p{L}*",
      "(?:nos|notre)\\s+clients?",
      "(?:nous|ils)\\s+(?:font|fait|ont\\s+fait)\\s+confiance",
      "(?:font|fait)\\s+confiance\\s+à\\s+Axion[\\s-]?IA",
      "avis\\s+(?:de\\s+)?clients?",
    ),
  },
  {
    critere: 23,
    message: "tournure de prudence ou texte qui parle de la fiche",
    bloquant: false,
    regex: motif(
      "sans\\s+rien\\s+promettre",
      "sans\\s+promesses?",
      "nous\\s+ne\\s+(?:l(?:e|a|es)\\s+)?reprenons\\s+pas",
      // La fiche elle-même, pas « la fiche client n'est pas à jour ».
      `cette\\s+fiche\\s+${NE_PRONOM}(?:cite|reprend|mentionne|contient)(?![\\p{L}\\p{N}])[^.?!]*`,
      `la\\s+fiche\\s+${NE_PRONOM}(?:cite|reprend|mentionne)(?![\\p{L}\\p{N}])[^.?!]*`,
    ),
  },
  {
    critere: 32,
    message: "réservation en ligne",
    regex: motif(
      "calendly",
      "r[ée]servez\\s+(?:un\\s+cr[ée]neau|en\\s+ligne)",
      "prenez\\s+rendez[\\s-]vous\\s+en\\s+ligne",
    ),
  },
];

/** La page affiche déjà sa propre FAQ de licence : aucune question là-dessus (critère 33). */
const QUESTION_DE_LICENCE = motif(
  "licences?",
  "r[ée]utilis\\p{L}*",
  "libres?\\s+(?:de\\s+droits?|d['’]\\s*(?:utilisation|usage))",
  "droits?\\s+d['’]\\s*(?:utilisation|usage|auteur)",
);
/** Le vocabulaire ci-dessus ne compte que si la question vise l'image ou sa licence. */
const VISE_LIMAGE = motif(
  NOM_IMAGE,
  "(?:ce|cet|cette)\\s+(?:logo|ic[ôo]ne|pictogramme)",
  "CC[\\s-]BY",
  "creative\\s+commons",
);

/** Tous les textes publiés d'une fiche, avec le nom du champ. */
export function textesPublies(fiche: FicheReecrite): Array<{ champ: string; texte: string }> {
  return [
    ...CHAMPS_COURTS.map((champ) => ({ champ: champ as string, texte: fiche[champ] })),
    { champ: "description", texte: fiche.description },
    { champ: "keywordsPrimary", texte: fiche.keywordsPrimary },
    ...fiche.keywordsSecondary.map((texte) => ({ champ: "keywordsSecondary", texte })),
    ...fiche.faq.flatMap((q) => [
      { champ: "faq", texte: q.question },
      { champ: "faq", texte: q.reponse },
    ]),
  ];
}

/** Texte comparable : accents composés, apostrophes droites, espaces simples. */
function normaliser(texte: string): string {
  return texte.normalize("NFC").replace(/’/g, "'").replace(/\s+/g, " ").trim();
}

export function premierePhrase(texte: string): string {
  return /^.*?[.?!…](?=\s|$)/.exec(normaliser(texte))?.[0] ?? normaliser(texte);
}

const compterMots = (texte: string): number => normaliser(texte).split(" ").filter(Boolean).length;

export function controlerFiche(fiche: FicheReecrite, contexte: ContexteFiche): Manquement[] {
  const manquements: Manquement[] = [];
  const refuser = (critere: number, champ: string, message: string, extrait?: string): void => {
    manquements.push({ critere, champ, message, ...(extrait ? { extrait } : {}) });
  };
  const avertir = (critere: number, champ: string, message: string, extrait: string): void => {
    manquements.push({ critere, champ, message, extrait, bloquant: false });
  };

  const liensDesTextes: string[] = [];
  const image = { slug: contexte.slug, ville: contexte.villeSlug };
  // Texte inconnu : aucun chiffre, donc aucun refus.
  const chiffresImage = new Set((contexte.texteImage?.match(/\d+(?:[.,]\d+)?/g) ?? []).map(Number));

  for (const { champ, texte: brut } of textesPublies(fiche)) {
    if (!normaliser(brut)) {
      refuser(14, champ, "champ vide");
      continue;
    }
    const adresses = brut.match(LIEN_DANS_TEXTE) ?? [];
    liensDesTextes.push(...adresses);
    for (const adresse of adresses) {
      refuser(35, champ, "adresse dans un texte : elle va dans « liens »", adresse);
    }
    const texte = normaliser(brut)
      .replace(LIEN_DANS_TEXTE, " ")
      .replace(CHIFFRES_AUTORISES, " ")
      .replace(LICENCE_EXACTE, " ");

    for (const regle of REGLES) {
      const trouve = regle.regex.exec(texte);
      if (!trouve) continue;
      const message = trouve[0] === "€" ? MESSAGE_SIGNE_EURO : regle.message;
      const signaler = regle.bloquant === false ? avertir : refuser;
      signaler(regle.critere, champ, message, trouve[0]);
    }
    const enLettres = texte.match(NOMBRE_COMPOSE)?.find((n) => chiffresImage.has(valeurDe(n)));
    if (enLettres) refuser(1, champ, "chiffre de l'image écrit en lettres", enLettres);
    if (!estFicheGrenoble(image) && /grenobl/i.test(texte)) {
      refuser(5, champ, "Grenoble hors de sa fiche", "Grenoble");
    }
    if (CHAMPS_TITRE.has(champ) && /consultante?\s+(?:en\s+)?(?:IA|intelligence)/i.test(texte)) {
      refuser(5, champ, "« Consultant IA <ville> » en titre");
    }
    const interdit = extraitRefuseImage(champ, image, texte);
    if (interdit) {
      const direct = forbiddenClaimsFor(champ, image).exec(texte);
      refuser(7, champ, "interdit de la galerie", direct ? direct[0] : interdit);
    }
    if (champ !== "description" && champ !== "faq") {
      for (const o of trouverJargon(texte)) refuser(28, champ, `jargon : ${o.terme}`, o.extrait);
    }
  }

  if (!contexte.phrasesLibres) {
    const aPhrases = [
      ...CHAMPS_A_PHRASES.map((champ) => ({ champ: champ as string, texte: fiche[champ] })),
      ...fiche.faq.map((q) => ({ champ: "faq", texte: q.reponse })),
    ];
    for (const { champ, texte } of aPhrases) {
      const phrases = normaliser(texte.replace(LIEN_DANS_TEXTE, " ")).split(/(?<=[.?!…])\s+/);
      for (const phrase of phrases) {
        const mots = motsDePhrase(phrase);
        if (mots > MOTS_PAR_PHRASE) {
          const signaler = mots > MOTS_PAR_PHRASE_MAX ? refuser : avertir;
          signaler(23, champ, `phrase de ${mots} mots (${MOTS_PAR_PHRASE} au plus)`, phrase);
        }
      }
    }
  }

  // Les adresses sont déjà refusées au critère 35 : elles ne sont pas du jargon.
  const textesLongs = [fiche.description, ...fiche.faq.flatMap((q) => [q.question, q.reponse])].map(
    (t) => t.replace(LIEN_DANS_TEXTE, " "),
  );
  for (const o of jargonNonTolere(textesLongs)) {
    refuser(28, "description/faq", `jargon répété ou non traduit : ${o.terme}`, o.extrait);
  }

  // Longueurs et formes (critères 9, 11, 12, 13, 22, 24, 30).
  const title = normaliser(fiche.title);
  const alt = normaliser(fiche.alt);
  const meta = normaliser(fiche.metaDescription);
  if (alt.length < 30 || alt.length > 125) refuser(9, "alt", `${alt.length} caractères (30 à 125)`);
  if (/^(?:image|photo)\s+(?:de|d')/i.test(alt)) refuser(9, "alt", "commence par « image de »");
  if (title.length > 60) refuser(11, "title", `${title.length} caractères (60 au plus)`);
  if (/^axion[\s-]?ia\s*[—–|:-]/i.test(title)) refuser(11, "title", "préfixe de marque");
  if (/(?:…|\.\.\.|[—–|:,-])$/.test(title)) refuser(11, "title", "titre coupé");
  if (meta.length < 140 || meta.length > 160) {
    refuser(12, "metaDescription", `${meta.length} caractères (140 à 160)`);
  }
  if (normaliser(fiche.caption).toLowerCase() === alt.toLowerCase()) {
    refuser(13, "caption", "identique à l'alt");
  }
  const phrasesResume = normaliser(fiche.aiSummary)
    .split(/(?<=[.?!])\s+/)
    .filter(Boolean);
  if (phrasesResume.length > 2) refuser(22, "aiSummary", "plus de deux phrases");
  if (fiche.faq.length < 2 || fiche.faq.length > 4) {
    refuser(24, "faq", `${fiche.faq.length} question(s) (2 à 4)`);
  }
  for (const q of fiche.faq) {
    if (compterMots(q.reponse) > 50) refuser(24, "faq", "réponse de plus de 50 mots", q.question);
  }
  if (!estImageDeMarque(contexte) && !premierePhrase(fiche.description).endsWith("?")) {
    refuser(30, "description", "ne s'ouvre pas par une question d'identification");
  }
  for (const q of fiche.faq) {
    const question = normaliser(q.question);
    const licence = QUESTION_DE_LICENCE.exec(question);
    if (licence && VISE_LIMAGE.test(question))
      refuser(33, "faq", "question de licence, la page l'affiche déjà", licence[0]);
  }
  const { situation, secteur, processus, offre } = fiche.angle;
  const situationSeule = motsSeuls(situation);
  if (
    situationSeule.trim() &&
    motsSeuls(premierePhrase(fiche.description)).includes(situationSeule)
  ) {
    avertir(30, "description", "l'ouverture recopie la situation de l'angle", situation);
  }
  if (!situation.trim()) refuser(34, "angle.situation", "angle incomplet");
  if (!secteur.trim()) refuser(34, "angle.secteur", "angle incomplet");
  if (processus.length === 0 || !processus.every((p) => PROCESSUS_IDS.has(p))) {
    refuser(34, "angle.processus", "processus absent ou inconnu");
  }
  const offreChoisie = Object.hasOwn(OFFRES, offre) ? OFFRES[offre] : null;
  if (!offreChoisie) refuser(34, "angle.offre", "offre absente ou inconnue");

  // Maillage et prochaine étape (critères 32 et 35).
  const liens = [
    ...fiche.liens,
    ...liensDesTextes.map((l) =>
      l.replace(/^https?:\/\/(?:www\.)?axion-ia\.com/, "").replace(/\.$/, ""),
    ),
  ];
  for (const lien of liens) {
    if (!estLienAutorise(lien)) refuser(35, "liens", "lien hors liste blanche", lien);
  }
  const service = LIENS_SERVICE_PAR_MODULE[contexte.module];
  if (service && !service.some((l) => fiche.liens.includes(l))) {
    refuser(35, "liens", `page service du module absente (${service.join(" ou ")})`);
  }
  if (offreChoisie && !fiche.liens.includes(offreChoisie.lien)) {
    refuser(35, "liens", "lien de l'offre choisie absent", offreChoisie.lien);
  }
  const ville = contexte.villeSlug ? lienVille(contexte.villeSlug) : null;
  if (ville && !fiche.liens.includes(ville)) refuser(35, "liens", "lien de la ville absent", ville);
  const partout = textesPublies(fiche).some((t) =>
    /partout\s+en\s+France/i.test(normaliser(t.texte)),
  );
  if (partout && !fiche.liens.includes(LIENS.implantations)) {
    refuser(
      35,
      "liens",
      "« partout en France » sans le lien des implantations",
      LIENS.implantations,
    );
  }
  if (![LIENS.contact, LIENS.journeeIa].some((l) => fiche.liens.includes(l))) {
    refuser(32, "liens", "aucune prochaine étape (contact ou Journée IA)");
  }
  if (
    fiche.angle.profil === "ETI" &&
    (offre === "journeeIa" ||
      liens.includes(LIENS.journeeIa) ||
      textesPublies(fiche).some((t) => /journ[ée]e\s+IA/i.test(t.texte)))
  ) {
    refuser(32, "liens", "Journée IA proposée à une ETI");
  }

  return manquements.sort((a, b) => a.critere - b.critere);
}
