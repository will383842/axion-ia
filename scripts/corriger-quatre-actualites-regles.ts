/**
 * Règles PURES de `scripts/corriger-quatre-actualites.ts` : deux remplacements exacts, plus la
 * formule avec lien dans le corps HTML, dans quatre actualités, et rien d'autre.
 * Aucun accès à la base ni au réseau ici.
 */

/** Liste blanche, en dur : aucune autre actualité n'est lue ni écrite. */
export const SLUGS_AUTORISES = [
  "muse-ember-1-1-meta-petit-modele-entreprise",
  "enquete-anthropic-ia-plus-sure-attente-principale",
  "aws-quick-grande-echelle-quatre-axes-dxc",
  "paddock-pro-churchill-downs-assistant-ia-pic-de-trafic",
] as const;

export interface Occurrence {
  readonly avant: string;
  readonly apres: string;
}

export interface Resultat {
  readonly texte: string;
  readonly occurrences: ReadonlyArray<Occurrence>;
}

// Espace simple, insécable, retour à la ligne, ou leur écriture en entité HTML.
const UNE_ESP = "\\s|&nbsp;|&#160;|&#8239;";
const ESP = `(?:${UNE_ESP})+`;
// Apostrophe droite ou typographique, en caractère ou en entité HTML.
const APOS = "(?:['’]|&#0?39;|&#x27;|&apos;|&rsquo;|&#8217;|&#x2019;)";
const BALISE_LIGNE = "<\\/?(?:a|abbr|b|em|i|mark|small|span|strong|u)(?:\\s[^<>]*)?>";

const phrase = (...mots: string[]) =>
  new RegExp(`(?<!\\p{L})${mots.join(ESP)}(?![\\p{L}\\p{N}])`, "gu");

const OFFRE = phrase("Diagnostic", "IA", "gratuit");
// La même offre, dont les deux premiers mots portent un lien vers /audit ou /fr/audit : le lien part avec.
const OFFRE_AVEC_LIEN = new RegExp(
  `<a(?:\\s[^<>]*)?\\shref=(["'])(?:/fr)?/audit/?\\1[^<>]*>(?:${UNE_ESP})*Diagnostic${ESP}IA(?:${UNE_ESP})*</a>${ESP}gratuit(?![\\p{L}\\p{N}])`,
  "gu",
);
const PUBLIC = phrase("Pour", "une", "direction", `d${APOS}ETI`, "ou", "de", "grand", "groupe");

// Déterminant déjà présent : il est gardé, « un » n'est pas répété (« un Diagnostic… », « votre Diagnostic… »).
const DETERMINANT = new RegExp(
  `(?<!\\p{L})(?:un|le|du|au|ce|mon|ton|son|notre|votre|leur)${ESP}(?:${BALISE_LIGNE}|[«“"]|${UNE_ESP})*$`,
  "iu",
);
// « de » et « que » s'élident devant « un » : « d'un », « qu'un ».
const A_ELIDER = new RegExp(`(?<!\\p{L})(d|qu)e${ESP}((?:${BALISE_LIGNE})*)$`, "iu");

const FIN_A_IGNORER = new RegExp(
  `(?:${BALISE_LIGNE}|[«“("]|&nbsp;|&#160;|&#8239;|[^\\S\\n])$`,
  "iu",
);

/** Ce qui précède laisse-t-il l'expression en tête de phrase, de titre ou de bloc ? */
function enTete(avant: string, html: boolean): boolean {
  let reste = avant;
  for (;;) {
    if (/=["']$/.test(reste)) return true; // début d'un attribut (alt, title)
    if (reste.endsWith("\n")) {
      // En HTML, un retour simple n'est qu'une espace ; en texte brut, il ouvre une ligne.
      if (!html || /\n[^\S\n]*\n$/.test(reste)) return true;
      reste = reste.slice(0, -1);
      continue;
    }
    const fin = FIN_A_IGNORER.exec(reste);
    if (!fin) break;
    reste = reste.slice(0, fin.index);
  }
  if (reste === "") return true;
  if (/<[^<>]+>$/.test(reste)) return true; // balise de bloc : <p>, <h2>, <li>, <br>…
  if (/(?:^|\n)[^\S\n]*(?:[-–—•*→#]+|\d+[.)])$/u.test(reste)) return true; // puce ou titre en texte brut
  return /[.!?…]$/u.test(reste);
}

interface Edition {
  debut: number;
  fin: number;
  par: string;
}

function editionOffre(texte: string, debut: number, fin: number, html: boolean): Edition {
  const avant = texte.slice(0, debut);
  if (DETERMINANT.test(avant)) return { debut, fin, par: "premier échange gratuit" };
  const elision = A_ELIDER.exec(avant);
  if (elision) {
    const apostrophe = /’|&rsquo;|&#8217;/.test(texte) ? "’" : "'";
    return {
      debut: elision.index,
      fin,
      par: `${elision[1]}${apostrophe}${elision[2]}un premier échange gratuit`,
    };
  }
  return { debut, fin, par: `${enTete(avant, html) ? "Un" : "un"} premier échange gratuit` };
}

const CONTEXTE = 70;

/**
 * Applique les deux remplacements. Rejouée sur son propre résultat, ne change plus rien.
 * `corpsHtml` (champ `body` seulement) : remplace aussi la formule dont « Diagnostic IA » est un lien.
 */
export function remplacerDansTexte(texte: string, { corpsHtml = false } = {}): Resultat {
  const html = /<\/?[a-z][^<>]*>/i.test(texte);
  const editions: Edition[] = [
    ...[...texte.matchAll(OFFRE), ...(corpsHtml ? texte.matchAll(OFFRE_AVEC_LIEN) : [])].map((m) =>
      editionOffre(texte, m.index, m.index + m[0].length, html),
    ),
    ...[...texte.matchAll(PUBLIC)].map((m) => ({
      debut: m.index,
      fin: m.index + m[0].length,
      par: "Pour une direction de TPE ou de PME",
    })),
  ].sort((a, b) => a.debut - b.debut);

  let sortie = "";
  let curseur = 0;
  const occurrences: Occurrence[] = [];
  for (const { debut, fin, par } of editions) {
    sortie += texte.slice(curseur, debut) + par;
    curseur = fin;
    const gauche = texte.slice(Math.max(0, debut - CONTEXTE), debut);
    const droite = texte.slice(fin, fin + CONTEXTE);
    occurrences.push({
      avant: `${gauche}[${texte.slice(debut, fin)}]${droite}`,
      apres: `${gauche}[${par}]${droite}`,
    });
  }
  return { texte: sortie + texte.slice(curseur), occurrences };
}

// Mêmes enveloppes et mêmes clés que `parseFaqItems`, le lecteur de la page publique.
const ENVELOPPES_FAQ = ["faq", "items", "faqs", "questions", "faqItems", "mainEntity"];
const CLES_FAQ = new Set(
  "question q Q name titre title answer a A reponse réponse text contenu content".split(" "),
);

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Remplace dans les questions et réponses de `faqJson` ; tout le reste du JSON est rendu tel quel. */
export function remplacerDansFaq(faq: unknown): {
  valeur: unknown;
  occurrences: ReadonlyArray<Occurrence>;
} {
  const occurrences: Occurrence[] = [];
  const entree = (e: unknown): unknown => {
    if (!estObjet(e)) return e;
    return Object.fromEntries(
      Object.entries(e).map(([cle, v]) => {
        if (cle === "acceptedAnswer") return [cle, entree(v)];
        if (typeof v !== "string" || !CLES_FAQ.has(cle)) return [cle, v];
        const r = remplacerDansTexte(v);
        occurrences.push(...r.occurrences);
        return [cle, r.texte];
      }),
    );
  };
  if (Array.isArray(faq)) return { valeur: faq.map(entree), occurrences };
  if (estObjet(faq)) {
    const cle = ENVELOPPES_FAQ.find((c) => Array.isArray(faq[c]));
    if (cle) return { valeur: { ...faq, [cle]: (faq[cle] as unknown[]).map(entree) }, occurrences };
  }
  return { valeur: faq, occurrences };
}

/** Formules voisines laissées en place (casse ou tournure différente) : à relire par un humain. */
export function formulesVoisines(texte: string): string[] {
  const motif = new RegExp(`diagnostic${ESP}IA|d${APOS}ETI|grands?${ESP}groupes?`, "giu");
  return [...texte.matchAll(motif)].map((m) =>
    texte.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40),
  );
}
