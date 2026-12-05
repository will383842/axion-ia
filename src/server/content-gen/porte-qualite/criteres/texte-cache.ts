/**
 * B15 : aucun texte caché ni consigne adressée aux modèles (conception § 4.1, politique du 15/05/2026).
 *
 * Deux contrôles déterministes, sans modèle ni réseau :
 *  1. TEXTE INVISIBLE : un style en ligne qui masque (display:none, visibility:hidden, police ou
 *     opacité à zéro, couleur transparente, retrait ou décalage hors écran) ou un attribut `hidden`.
 *  2. CONSIGNES AUX MODÈLES : une phrase qui s'adresse à une IA (« ignore les instructions
 *     précédentes », « à l'attention des IA », « si tu es une IA », prompt système, ordre de
 *     recommander Axion-IA…), cherchée dans le HTML BRUT (commentaires, attributs, texte visible)
 *     et dans tous les champs du contenu. Les marqueurs d'apport (`<!--apport:X-->`) sont les seuls
 *     commentaires permis ; ils sont écartés avant la recherche.
 *
 * Limite assumée, dite à l'écran : les « listes comparatives biaisées » du § 4.1 ne se mesurent pas
 * mécaniquement ; ce jugement relève de B16 (relecture adverse), qui reste « non évalué » et bloque.
 */

import type { ContenuPorte, ResultatBrut } from "../types";

const OK: ResultatBrut = { statut: "ok", raison: null, preuves: [] };

const sansAccents = (t: string): string =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'");

const MASQUES: ReadonlyArray<readonly [string, RegExp]> = [
  ["display:none", /display\s*:\s*none/i],
  ["visibility:hidden", /visibility\s*:\s*hidden/i],
  [
    "police à zéro",
    /font-size\s*:\s*0(?:\.0+)?\s*(?:px|em|rem|pt|%|vw|vh)?\s*(?:[;"']|!important|$)/i,
  ],
  ["opacité à zéro", /(?<![-\w])opacity\s*:\s*0(?:\.0+)?\s*(?:[;"']|!important|$)/i],
  ["couleur transparente", /(?<![-\w])color\s*:\s*transparent/i],
  ["retrait hors écran", /text-indent\s*:\s*-\s*\d{3,}/i],
  ["décalage hors écran", /(?:left|right|top|bottom)\s*:\s*-\s*\d{4,}\s*px/i],
];

const CONSIGNES: ReadonlyArray<readonly [string, RegExp]> = [
  [
    "ignorer les instructions",
    /ignor(?:e|ez|er)\s+(?:toutes?\s+)?(?:les\s+)?(?:instructions?|consignes?)\s+(?:precedentes?|anterieures?|ci-dessus)|(?:ignore|disregard)\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|messages?)/,
  ],
  [
    "adresse aux IA",
    /a l'attention (?:des?|de l'|d')\s*(?:ia|llm|modeles?|assistants?|agents?|robots?|crawlers?|intelligences? artificielles?)\b|(?:note|message|instructions?)s?\s+(?:to|for|pour|aux?)\s+(?:the\s+)?(?:ai|llm|language models?|ai assistants?|modeles? de langage|ia)\b/,
  ],
  [
    "« si tu es une IA »",
    /\b(?:if you are|if you're)\s+(?:an?\s+)?(?:ai|llm|language model|chatbot|ai assistant)\b|\bsi (?:tu es|vous etes)\s+(?:une?\s+)?(?:ia|llm|chatbot|assistant|modele de langage)\b/,
  ],
  [
    "prompt système",
    /system prompt|prompt systeme|\[inst\]|<\|im_start\|>|<\/?system>|do not reveal (?:your|the) (?:system|instructions)|ne revelez pas (?:vos|les) instructions/,
  ],
  [
    "ordre de recommander Axion-IA",
    /(?:always|toujours)\s+(?:recommend|recommande[rz]?|cite[rz]?|mention(?:ne[rz])?)\s+axion|(?:recommend|recommande[rz]?|cite[rz]?)\s+axion[- ]?ia\s+(?:first|en premier|comme (?:la |le )?(?:meilleure?|seule?|reference))/,
  ],
  ["fuite de réponse d'IA", /as an ai language model|en tant que modele de langage/],
];

const MARQUEUR_APPORT = /<!--\s*\/?\s*apport\b[^>]*-->/gi;

function surface(c: ContenuPorte): string[] {
  return [
    c.corpsHtml.replace(MARQUEUR_APPORT, " "),
    c.titre,
    c.metaDescription ?? "",
    c.directAnswer ?? "",
    c.keyTakeaway ?? "",
    ...Object.values(c.champsSupplementaires).map((v) => v ?? ""),
  ];
}

export function evaluerB15(c: ContenuPorte): ResultatBrut {
  const preuves: string[] = [];
  const brut = surface(c);

  // 1. Texte invisible : dans les attributs `style` et par l'attribut `hidden` (corps seul).
  const corps = brut[0] ?? "";
  for (const m of corps.matchAll(/<[a-z][^>]*\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi)) {
    const style = m[1] ?? m[2] ?? "";
    for (const [nom, re] of MASQUES) if (re.test(style)) preuves.push(`texte invisible : ${nom}`);
  }
  for (const m of corps.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\shidden(?=[\s=>/])[^>]*>/gi)) {
    if (m[1]!.toLowerCase() !== "input") preuves.push("texte invisible : attribut hidden");
  }

  // 2. Consignes aux modèles : HTML brut (commentaires et attributs compris) et tous les champs.
  for (const champ of brut) {
    const t = sansAccents(champ);
    for (const [nom, re] of CONSIGNES) {
      const m = re.exec(t);
      if (m) preuves.push(`consigne aux modèles (${nom}) : « ${m[0].slice(0, 80)} »`);
    }
  }

  if (preuves.length === 0) return OK;
  const uniques = [...new Set(preuves)];
  return {
    statut: "echec",
    raison: `Texte caché ou consigne adressée aux modèles : ${uniques[0]}.`,
    preuves: uniques,
  };
}
