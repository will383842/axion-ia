// Filet d'affichage : des fiches publiques de la galerie portent encore en base
// des tarifs qui n'existent plus. En attendant leur réécriture, tout montant est
// retiré À LA LECTURE publique. Rien n'est écrit en base ; la console
// d'administration continue de voir les textes d'origine.

const ESPACE = "[ \\u00a0\\u202f]";
const NOMBRE = "(?:\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)";
const TAXE = `(?:${ESPACE}?(?:HT|TTC)(?![\\p{L}]))?`;
const UNITE = "(?:€|(?:euros?|EUR)(?![\\p{L}]))";
const PERIODE = `(?:${ESPACE}?(?:\\/|par )${ESPACE}?(?:jour|mois|an|personne|participant)(?![\\p{L}]))?`;

/** Un montant : « 490 € HT », « €490 », « 10 k€ », « 47 euros », « 490 » seul. */
const MONTANT =
  `(?:(?:€${ESPACE}?${NOMBRE}` +
  `|(?<![\\d.,])${NOMBRE}${ESPACE}?(?:[kKM]${ESPACE}?)?${UNITE}` +
  `|(?<![\\d.,])(?:\\d{1,3}${ESPACE})?490(?!\\d|[.,]\\d|${ESPACE}?(?:px|%)))` +
  `${TAXE}${PERIODE})`;

const A_UN_MONTANT = new RegExp(MONTANT, "iu");
/** « à 490 € », « dès 490 € », « à partir de 490 € » : se retire sans casser la phrase. */
const COMPLEMENT = new RegExp(
  `,?${ESPACE}*(?<![\\p{L}\\d])(?:à partir de|dès|au prix de|au tarif de|pour seulement|à seulement|à)${ESPACE}+${MONTANT}`,
  "giu",
);
/** « audits 490 € », « audit IA 490€ ». */
const APRES_AUDIT = new RegExp(`(?<=(?<![\\p{L}])audits?(?: IA)?)${ESPACE}+${MONTANT}`, "giu");
/** Après ces mots, retirer le complément laisserait une phrase tronquée. */
const AVANT_INTERDIT =
  /(?:(?<![\p{L}])(?:est|sont|revient|reviennent|coûte|coûtent|passe|passent|démarr\p{L}*|commenc\p{L}*|débute\p{L}*|proposée?s?|accessibles?|disponibles?|facturée?s?|fixée?s?|vendue?s?|monte|descend|jusqu['’])|\d[   ]?€?)\s*$/iu;
/** Phrase dont le sujet est le prix lui-même : elle part en entier. */
const PHRASE_DE_PRIX =
  /^[^\p{L}\d]*(?:dès|à partir de)(?![\p{L}])|(?<![\p{L}])(?:tarifs?|prix|budget)(?![\p{L}])/iu;
const FIN_DE_PHRASE = /(?<=[.!?…])\s+(?=[\p{Lu}\d«"“])/u;
const SEPARATEUR = /( — | – | · | \| | - |[   ]?; )/u;

export function contientMontant(texte: string): boolean {
  return A_UN_MONTANT.test(texte);
}

function ponctuer(texte: string): string {
  return texte
    .replace(/ {2,}/g, " ")
    .replace(/ +([,.…])/g, "$1")
    .replace(/,(?: ?,)+/g, ",")
    .replace(/[,;:]+(?=[.!?…])/g, "")
    .replace(/(?:\s+[—–·|-]|[ \u00a0\u202f]*[,;:])+\s*$/u, "")
    .trim();
}

function nettoyerPhrase(phrase: string): string {
  if (!contientMontant(phrase)) return phrase;

  // 1. Retrait chirurgical : parenthèse tarifaire ou complément de prix.
  if (!PHRASE_DE_PRIX.test(phrase)) {
    const essai = ponctuer(
      phrase
        .replace(/[  ]*\([^()]*\)/gu, (p) => (contientMontant(p) ? "" : p))
        .replace(COMPLEMENT, (m: string, position: number, entier: string) =>
          AVANT_INTERDIT.test(entier.slice(0, position)) ? m : "",
        )
        .replace(APRES_AUDIT, ""),
    );
    if (!contientMontant(essai) && /^[^,;:.!?—–·|-]/u.test(essai)) return essai;
  }

  // 2. Sinon on retire le segment (« … — … ») qui porte le montant, ou la phrase.
  const morceaux = phrase.split(SEPARATEUR);
  let resultat = "";
  for (let i = 0; i < morceaux.length; i += 2) {
    const segment = morceaux[i] ?? "";
    if (contientMontant(segment) || !segment.trim()) continue;
    resultat += resultat ? `${morceaux[i - 1] ?? " "}${segment}` : segment;
  }
  return ponctuer(resultat);
}

/** Texte sans montant. Un texte qui n'en contient pas est rendu à l'identique. */
export function retirerPrix(texte: string): string {
  if (!contientMontant(texte)) return texte;
  return texte
    .split("\n")
    .map((ligne) =>
      contientMontant(ligne)
        ? ligne.split(FIN_DE_PHRASE).map(nettoyerPhrase).filter(Boolean).join(" ")
        : ligne,
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const CHAMPS_TEXTE = [
  "alt",
  "caption",
  "description",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "aiSummary",
  "embedTitle",
] as const;

const REPLI_SANS_TITRE = "Visuel Axion-IA.com";

/** Traduction d'une fiche : un champ vidé reprend le titre de la fiche. */
function traductionSansPrix<T extends object>(traduction: T): T {
  const copie = { ...traduction } as Record<string, unknown>;
  const titreLu = copie["title"];
  const titre = typeof titreLu === "string" ? retirerPrix(titreLu) || REPLI_SANS_TITRE : null;
  if (titre !== null) copie["title"] = titre;

  for (const champ of CHAMPS_TEXTE) {
    const valeur = copie[champ];
    if (typeof valeur !== "string" || !contientMontant(valeur)) continue;
    copie[champ] = retirerPrix(valeur) || (titre ?? REPLI_SANS_TITRE);
  }
  // Texte lu DANS l'image : s'il ne reste rien, on n'affiche pas le bloc.
  const lu = copie["embeddedText"];
  if (typeof lu === "string") copie["embeddedText"] = retirerPrix(lu) || null;

  return copie as unknown as T;
}

/** Mots-clés de l'image et traductions jointes. */
function visuelSansPrix<T extends object>(visuel: T): T {
  const copie = { ...visuel } as Record<string, unknown>;
  const principal = copie["keywordsPrimary"];
  if (typeof principal === "string" && contientMontant(principal)) copie["keywordsPrimary"] = null;
  const secondaires = copie["keywordsSecondary"];
  if (Array.isArray(secondaires)) {
    copie["keywordsSecondary"] = secondaires.filter(
      (mot) => typeof mot !== "string" || !contientMontant(mot),
    );
  }
  const traductions = copie["translations"];
  if (Array.isArray(traductions)) {
    copie["translations"] = traductions.map((t: object) => traductionSansPrix(t));
  }
  return copie as unknown as T;
}

/** Liste de visuels (grille, images liées, presse). */
export function visuelsSansPrix<T extends object>(visuels: T[]): T[] {
  return visuels.map((v) => visuelSansPrix(v));
}

/** Ligne « traduction + visuel » lue par la page d'une fiche. */
export function ficheSansPrix<T extends { image?: object | null }>(fiche: T): T {
  const copie = traductionSansPrix(fiche);
  return copie.image ? { ...copie, image: visuelSansPrix(copie.image) } : copie;
}
