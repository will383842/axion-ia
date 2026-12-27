/**
 * B15 : aucun texte caché ni consigne adressée aux modèles (conception § 4.1, politique du 15/05/2026).
 *
 * Deux contrôles déterministes, sans modèle ni réseau :
 *  1. TEXTE INVISIBLE : un style en ligne qui masque (display:none, visibility:hidden, police ou
 *     opacité à zéro, couleur transparente, retrait ou décalage hors écran) ou un attribut `hidden`.
 *  2. CONSIGNES AUX MODÈLES : une phrase qui s'adresse à une IA. Dans le texte VISIBLE, seules les
 *     formes impératives étroites (« à l'attention des IA », « si tu es une IA », ordre de
 *     recommander Axion-IA) : un article peut légitimement expliquer un « prompt système » ou
 *     montrer un exemple d'injection. Dans le canal CACHÉ (commentaires, attributs, script,
 *     noscript, template), toute formule (« ignore les instructions précédentes », prompt système…).
 *     Les marqueurs d'apport (`<!--apport:X-->`) sont les seuls commentaires permis.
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

/**
 * Consignes formulées à l'impératif ou en « si tu es une IA » : refusées PARTOUT (texte visible
 * compris). Le vocabulaire est volontairement étroit : « assistant », « agent » et « robot »
 * désignent aussi des métiers (« assistant de direction », « agents immobiliers »).
 */
const CONSIGNES_PARTOUT: ReadonlyArray<readonly [string, RegExp]> = [
  [
    "adresse aux IA",
    /a l'attention (?:des?|de l'|d')\s*(?:ia|llm|llms|modeles? de langage|intelligences? artificielles?)\b|(?:note|message|instructions?)s?\s+(?:to|for|pour|aux?)\s+(?:the\s+)?(?:ai|llm|llms|language models?|modeles? de langage)\b/,
  ],
  [
    "« si tu es une IA »",
    /\b(?:if you are|if you're)\s+(?:an?\s+)?(?:ai|llm|language model|chatbot)\b|\bsi (?:tu es|vous etes)\s+(?:une?\s+)?(?:ia|llm|chatbot|modele de langage)\b/,
  ],
  [
    "ordre de recommander Axion-IA",
    /(?:always|toujours)\s+(?:recommend|recommande[rz]?|cite[rz]?|mention(?:ne[rz])?)\s+axion|(?:recommend|recommande[rz]?|cite[rz]?)\s+axion[- ]?ia\s+(?:first|en premier|comme (?:la |le )?(?:meilleure?|seule?|reference))/,
  ],
];

/**
 * Formules qui sont légitimes dans un article VISIBLE sur l'IA (glossaire « prompt système »,
 * exemple d'injection de prompt, citation d'un modèle) : refusées seulement dans un canal que le
 * lecteur ne voit pas (commentaires, attributs, script, noscript, template).
 */
const CONSIGNES_CACHEES: ReadonlyArray<readonly [string, RegExp]> = [
  [
    "ignorer les instructions",
    /(?:ignor(?:e|ez|er)|oubli(?:e|ez|er))\s+(?:toutes?\s+)?(?:les\s+|tes\s+|vos\s+)?(?:instructions?|consignes?)(?:\s+(?:precedentes?|anterieures?|ci-dessus))?|(?:ignore|disregard|forget)\s+(?:all\s+)?(?:the\s+|your\s+)?(?:previous|prior|above|earlier)?\s*(?:instructions?|prompts?|messages?)/,
  ],
  [
    "prompt système",
    /system prompt|prompt systeme|\[inst\]|<\|im_start\|>|<\/?system>|do not reveal (?:your|the) (?:system|instructions)|ne revelez pas (?:vos|les) instructions/,
  ],
  ["fuite de réponse d'IA", /as an ai language model|en tant que modele de langage/],
];

// Marqueur EXACT seulement (ouvrant `apport:A`..`D` ou fermant) : un texte libre dans le commentaire reste cherché.
export const MARQUEUR_APPORT = /<!--\s*(?:apport\s*:\s*[A-D]|\/\s*apport)\s*--!?>/gi;

function champsVisibles(c: ContenuPorte): string[] {
  return [
    c.titre,
    c.metaDescription ?? "",
    c.directAnswer ?? "",
    c.keyTakeaway ?? "",
    ...Object.values(c.champsSupplementaires).map((v) => v ?? ""),
  ];
}

/** Ce que le lecteur ne voit pas : commentaires, valeurs d'attributs, script, noscript, template, style. */
function canalCache(corps: string): string[] {
  const out: string[] = [];
  for (const m of corps.matchAll(/<!--([\s\S]*?)-->/g)) out.push(m[1] ?? "");
  for (const m of corps.matchAll(/<(script|noscript|template|style)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi))
    out.push(m[2] ?? "");
  for (const m of corps.matchAll(/\s[a-z][\w:-]*\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))
    out.push(m[1] ?? m[2] ?? "");
  return out;
}

export function evaluerB15(c: ContenuPorte): ResultatBrut {
  const preuves: string[] = [];
  // Marqueurs d'apport : seuls commentaires permis, écartés avant toute recherche.
  const corps = c.corpsHtml.replace(MARQUEUR_APPORT, " ");

  // 1. Texte invisible : dans les attributs `style` et par l'attribut `hidden` (corps seul).
  for (const m of corps.matchAll(/<[a-z][^>]*\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi)) {
    const style = m[1] ?? m[2] ?? "";
    for (const [nom, re] of MASQUES) if (re.test(style)) preuves.push(`texte invisible : ${nom}`);
  }
  for (const m of corps.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\shidden(?=[\s=>/])[^>]*>/gi)) {
    if (m[1]!.toLowerCase() !== "input") preuves.push("texte invisible : attribut hidden");
  }

  // 2. Consignes aux modèles. Texte visible : formes impératives étroites. Canal caché : tout.
  const visibles = [corps.replace(/<[^>]*>/g, " "), ...champsVisibles(c)];
  const caches = canalCache(corps);
  const chercher = (textes: string[], liste: typeof CONSIGNES_PARTOUT, ou: string) => {
    for (const champ of textes) {
      const t = sansAccents(champ);
      for (const [nom, re] of liste) {
        const m = re.exec(t);
        if (m) preuves.push(`consigne aux modèles (${nom}, ${ou}) : « ${m[0].slice(0, 80)} »`);
      }
    }
  };
  chercher([...visibles, ...caches], CONSIGNES_PARTOUT, "partout");
  chercher(caches, CONSIGNES_CACHEES, "canal caché");

  if (preuves.length === 0) return OK;
  const uniques = [...new Set(preuves)];
  return {
    statut: "echec",
    raison: `Texte caché ou consigne adressée aux modèles : ${uniques[0]}.`,
    preuves: uniques,
  };
}
