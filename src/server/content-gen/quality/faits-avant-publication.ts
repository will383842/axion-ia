/**
 * Faits AVANT publication (audit G7, M6, M10 ; liste de contrôle § 6, lignes 9, 10 et 19).
 *
 * La publication est automatique : la vérification doit donc précéder la mise en ligne, pas la
 * suivre. Fonction PURE, sans I/O, sans appel payant : elle ne dépense rien (la seule vérification
 * payante par article reste celle de `fact-check-claude`, déjà rattachée au jobId par le worker de
 * génération). Quatre règles, dans cet ordre :
 *
 *  1. Lien externe absent du catalogue (`detectHallucinations`) : l'article est RETENU.
 *  2. Actualité trop proche du résumé RSS (Jaccard ≥ 0,10 OU reprise de ≥ 25 % des séquences de 5
 *     mots de la source) : l'article est RETENU.
 *  3. Affirmation chiffrée sans source : la PHRASE est SUPPRIMÉE. Jamais de chiffre neuf, jamais de
 *     « chiffre plausible ». Une phrase est sourcée si son paragraphe porte un lien externe du
 *     catalogue. Le bloc « Sources » posé par la plateforme n'est pas une affirmation.
 *  4. Chiffre qui subsiste hors d'un bloc sourcé (intertitre, tableau, titre, méta, réponse directe,
 *     point clé, avis d'expert, FAQ) : RETENU,
 *     car le texte n'est pas modifiable sans changer la forme de la sortie. Une réduction de plus
 *     de 20 % du texte par les suppressions retient aussi l'article (trop de contenu inventé).
 *  5. (AUD-L3) Autorité invoquée sans source (« selon une étude… », loi, organisme), même sans
 *     chiffre : RETENU avec la phrase citée. Rien n'est supprimé.
 */

import { detectHallucinations } from "@/data/external-links/helpers";
import { couverteParLesSources, motifsAutorite } from "../fact-check/autorites-sans-source";
import {
  extraireAffirmationsAutorite,
  extractClaims as extraireToutesAffirmations,
  retirerSectionSourcesPlateforme,
} from "../fact-check/claims-extractor";
import { jaccardSimilarity, shingles } from "./plagiarism";

export const SEUIL_JACCARD_SOURCE_RSS = 0.1;
export const SEUIL_REPRISE_SOURCE_RSS = 0.25;
export const PART_MAX_TEXTE_RETIREE = 0.2;

export type CodeFaitsAvantPublication =
  | "lien-hors-catalogue"
  | "reprise-source-rss"
  | "chiffre-sans-source-irreparable"
  | "trop-de-phrases-retirees"
  | "autorite-sans-source";

export interface EntreeFaitsAvantPublication {
  readonly contentType: string;
  readonly output: Readonly<Record<string, unknown>>;
  readonly inputPayload: unknown;
}

export type DecisionFaitsAvantPublication =
  | {
      readonly action: "publier";
      readonly bodyHtml: string;
      readonly phrasesRetirees: ReadonlyArray<string>;
      /** Signaux non bloquants (ex. chiffre sourcé sans année). Absent quand il n'y en a pas. */
      readonly signaux?: ReadonlyArray<string>;
    }
  | {
      readonly action: "retenir";
      readonly code: CodeFaitsAvantPublication;
      readonly motif: string;
      readonly detail: Readonly<Record<string, unknown>>;
    };

/**
 * Une phrase « En 2026, l'article 50 de l'AI Act impose… » n'est pas une statistique : le motif
 * `stat_year` prend toute année suivie d'un nombre. Dans la barrière seulement (l'extracteur est
 * partagé avec le fact-check payant), on ne retient un `stat_year` que si la phrase porte aussi un
 * pourcentage, un montant ou une proportion (X sur Y, ratio, « x fois »).
 */
const SIGNE_QUANTIFIE =
  /%|€|\bEUR\b|\beuros?\b|\bM€|\bmilliards?\b|\bmillions?\b|\b\d+\s+(?:\p{L}+\s+){0,4}sur\s+\d+|\bratio\b|\b(?:x\s?\d+|\d+\s?x|\d+\s+fois|multipli\p{L}*)/iu;

/** Affirmations CHIFFRÉES seulement : une simple attribution (« selon … ») n'est pas un chiffre. */
const extractClaims = (texte: string) =>
  extraireToutesAffirmations(texte).filter(
    (c) => c.kind !== "attribution" && (c.kind !== "stat_year" || SIGNE_QUANTIFIE.test(c.sentence)),
  );

const texteNu = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Même calcul que les générateurs (`blog-from-rss`, `barometer-insight`) pour `output.bodyText`. */
export const texteNuDuCorps = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const compterMots = (html: string): number => {
  const t = texteNu(html);
  return t ? t.split(" ").length : 0;
};

const aUnLienCatalogue = (html: string): boolean => detectHallucinations(html).valid.length > 0;

const aUneAffirmationChiffree = (texte: string): boolean => extractClaims(texte).length > 0;

/** Sépare un paragraphe en phrases en gardant le HTML (coupure après . ! ? suivi d'une majuscule). */
function phrasesAvecHtml(contenu: string): string[] {
  return contenu.split(/(?<=[.!?])\s+(?=(?:<[^>]+>)*[A-ZÀÉÈÔÎÂÊÛ])/u);
}

const BALISES_VIDES = new Set(["br", "img", "wbr", "hr", "input", "source"]);
const BLOC_IMBRIQUE = /<(?:p|li|ul|ol|table|div|blockquote|section|h[1-6])\b/i;

/** Vrai si chaque balise ouverte dans le fragment y est refermée (et inversement). */
export function baliseEquilibree(fragment: string): boolean {
  const pile: string[] = [];
  for (const m of fragment.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>/g)) {
    const nom = (m[2] ?? "").toLowerCase();
    if (BALISES_VIDES.has(nom) || m[3] === "/") continue;
    if (m[1] === "/") {
      if (pile.pop() !== nom) return false;
    } else pile.push(nom);
  }
  return pile.length === 0;
}

/**
 * Retire des paragraphes `<p>` / `<li>` non sourcés les phrases qui portent un chiffre.
 * Échec fermé sur le HTML : un bloc qui contient un bloc imbriqué (liste dans une puce) ou une
 * phrase à retirer qui coupe une balise (`<strong>`, `<a>` à cheval sur deux phrases) n'est PAS
 * modifié ; son chiffre reste alors visible pour la règle 4, qui retient l'article.
 */
export function retirerPhrasesChiffreesSansSource(bodyHtml: string): {
  readonly bodyHtml: string;
  readonly retirees: string[];
} {
  const retirees: string[] = [];
  const corps = bodyHtml.replace(
    /<(p|li)(\s[^>]*)?>([\s\S]*?)<\/\1>/g,
    (bloc, balise: string, attrs: string | undefined, contenu: string) => {
      if (aUnLienCatalogue(contenu)) return bloc;
      if (BLOC_IMBRIQUE.test(contenu)) return bloc;
      const phrases = phrasesAvecHtml(contenu);
      const gardees: string[] = [];
      const aRetirer: string[] = [];
      for (const phrase of phrases) {
        if (aUneAffirmationChiffree(texteNu(phrase))) aRetirer.push(phrase);
        else gardees.push(phrase);
      }
      if (aRetirer.length === 0) return bloc;
      if (!aRetirer.every(baliseEquilibree)) return bloc;
      for (const phrase of aRetirer) retirees.push(texteNu(phrase).slice(0, 280));
      const reste = gardees.join(" ").trim();
      return texteNu(reste) === "" ? "" : `<${balise}${attrs ?? ""}>${reste}</${balise}>`;
    },
  );
  return { bodyHtml: corps, retirees };
}

/** Texte hors blocs sourcés et hors bloc « Sources » de la plateforme : ce qui reste non sourcé. */
function texteNonSource(bodyHtml: string): string {
  const sansSources = retirerSectionSourcesPlateforme(bodyHtml);
  const sansBlocSource = sansSources.replace(
    /<(p|li)(\s[^>]*)?>([\s\S]*?)<\/\1>/g,
    (bloc, _b: string, _a: string | undefined, contenu: string) =>
      aUnLienCatalogue(contenu) ? " " : bloc,
  );
  return texteNu(sansBlocSource);
}

/** Texte des paragraphes qui portent un lien externe du catalogue. */
function texteSource(bodyHtml: string): string {
  const blocs: string[] = [];
  for (const m of bodyHtml.matchAll(/<(p|li)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) {
    if (aUnLienCatalogue(m[2] ?? "")) blocs.push(texteNu(m[2] ?? ""));
  }
  return blocs.join(" ");
}

function textesSourceRss(inputPayload: unknown): string[] {
  if (typeof inputPayload !== "object" || inputPayload === null) return [];
  const p = inputPayload as Record<string, unknown>;
  const lire = (k: string): string => (typeof p[k] === "string" ? (p[k] as string) : "");
  // `rssContent` est souvent du HTML : ses balises gonfleraient les séquences de la source et
  // feraient baisser la part reprise (échec ouvert). On compare du texte nu.
  const titre = texteNu(lire("rssTitle"));
  const resume = texteNu(lire("rssContent") || lire("rssDescription"));
  return [resume, [titre, resume].filter(Boolean).join(". ")].filter((t) => t.trim().length > 0);
}

/** Part des séquences de 5 mots de la source reprises telles quelles dans l'article. */
export function partSourceReprise(article: string, source: string): number {
  const s = shingles(source);
  if (s.size === 0) return 0;
  const a = shingles(article);
  let communs = 0;
  for (const x of s) if (a.has(x)) communs++;
  return communs / s.size;
}

const ANNEE_DANS_PHRASE = /\b(?:19|20)\d{2}\b/;

/**
 * Signal (jamais un refus) : phrases qui portent un chiffre ET un lien du catalogue mais aucune
 * année. Règle : chiffre = valeur + année + source nommée + lien, dans la même phrase.
 */
export function chiffresSourcesSansAnnee(bodyHtml: string): string[] {
  const signaux: string[] = [];
  for (const m of bodyHtml.matchAll(/<(p|li)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) {
    const contenu = m[2] ?? "";
    if (!aUnLienCatalogue(contenu)) continue;
    for (const phrase of phrasesAvecHtml(contenu)) {
      const nu = texteNu(phrase);
      if (aUneAffirmationChiffree(nu) && !ANNEE_DANS_PHRASE.test(nu))
        signaux.push(nu.slice(0, 280));
    }
  }
  return signaux;
}

/** URL qui valent sources de l'article : liens du corps et sources gardées avec la sortie. */
function urlsSources(
  bodyHtml: string,
  output: Readonly<Record<string, unknown>>,
): ReadonlyArray<string> {
  const urls = [...bodyHtml.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"/g)].map((m) => m[1] ?? "");
  for (const cle of ["sourcesFactCheck", "dossierPreuves"]) {
    const liste = output[cle];
    if (!Array.isArray(liste)) continue;
    for (const x of liste as unknown[]) {
      const url = typeof x === "object" && x !== null ? (x as { url?: unknown }).url : undefined;
      if (typeof url === "string") urls.push(url);
    }
  }
  return urls;
}

/**
 * Phrases qui invoquent une autorité sans source rattachée. Couvertes : un paragraphe qui porte un
 * lien du catalogue, ou une référence nommée dont le domaine figure dans les sources de l'article.
 * Les intertitres n'affirment rien. Un champ hors du corps est aussi couvert quand un paragraphe
 * sourcé du corps porte le même texte ou organisme, ou la même expression d'autorité.
 */
function autoritesSansSource(
  bodyHtml: string,
  champs: ReadonlyArray<string>,
  urls: ReadonlyArray<string>,
): string[] {
  // Une fin de bloc (intertitre, cellule…) termine la phrase : sinon elle se colle à la suivante.
  const blocs = retirerSectionSourcesPlateforme(bodyHtml)
    .replace(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1>/gi, " ")
    .replace(/<(p|li)(\s[^>]*)?>([\s\S]*?)<\/\1>/g, (bloc, _b, _a, contenu: string) =>
      aUnLienCatalogue(contenu) ? " " : bloc,
    )
    .split(/<\/(?:p|li|td|th|blockquote|div|figcaption)>|<br\s*\/?>/i)
    .map(texteNu);
  const sources = texteSource(bodyHtml);
  const nonCouvertes = (t: string): string[] =>
    extraireAffirmationsAutorite(t)
      .map((c) => c.sentence)
      .filter((p) => !sources.includes(p) && !couverteParLesSources(motifsAutorite(p), urls));
  // Autorité non nommée par le motif (« selon McKinsey », « des études ») : l'expression elle-même
  // doit figurer dans le corps sourcé, sinon une autre étude sourcée couvrirait une étude inventée.
  const sourcesMinuscules = sources.toLowerCase();
  const dansLeCorpsSource = (p: string): boolean =>
    motifsAutorite(p).every((m) =>
      m.famille === "generique"
        ? sourcesMinuscules.includes((m.re.exec(p)?.[0] ?? p).toLowerCase())
        : m.re.test(sources),
    );
  const phrases = [
    ...blocs.flatMap(nonCouvertes),
    ...champs.flatMap((c) => nonCouvertes(c).filter((p) => !dansLeCorpsSource(p))),
  ];
  return [...new Set(phrases)];
}

export function controlerFaitsAvantPublication(
  entree: EntreeFaitsAvantPublication,
): DecisionFaitsAvantPublication {
  const corpsOrigine =
    typeof entree.output["bodyHtml"] === "string" ? entree.output["bodyHtml"] : "";

  // 1. Lien hors catalogue : bloquant (audit M6).
  const liens = detectHallucinations(corpsOrigine);
  if (liens.hallucinated.length > 0) {
    return {
      action: "retenir",
      code: "lien-hors-catalogue",
      motif: `${liens.hallucinated.length} lien(s) externe(s) hors catalogue : ${liens.hallucinated.slice(0, 3).join(", ")}`,
      detail: { liens: liens.hallucinated.slice(0, 10) },
    };
  }

  // 2. Actualité : reprise de la source bloquante (audit M10).
  if (entree.contentType === "blog_from_rss") {
    const article = texteNu(corpsOrigine);
    for (const source of textesSourceRss(entree.inputPayload)) {
      const jaccard = jaccardSimilarity(article, source);
      const reprise = partSourceReprise(article, source);
      if (jaccard >= SEUIL_JACCARD_SOURCE_RSS || reprise >= SEUIL_REPRISE_SOURCE_RSS) {
        return {
          action: "retenir",
          code: "reprise-source-rss",
          motif: `reprise trop proche de la source (Jaccard ${jaccard.toFixed(3)}, ${(reprise * 100).toFixed(0)} % des séquences reprises)`,
          detail: { jaccard, reprise },
        };
      }
    }
  }

  // 3. Chiffres sans source : la phrase disparaît (audit G7).
  const { bodyHtml, retirees } = retirerPhrasesChiffreesSansSource(corpsOrigine);
  if (retirees.length > 0) {
    const avant = compterMots(corpsOrigine);
    const part = avant === 0 ? 0 : (avant - compterMots(bodyHtml)) / avant;
    if (part > PART_MAX_TEXTE_RETIREE) {
      return {
        action: "retenir",
        code: "trop-de-phrases-retirees",
        motif: `${retirees.length} phrase(s) chiffrée(s) sans source, ${(part * 100).toFixed(0)} % du texte à retirer`,
        detail: { retirees: retirees.slice(0, 10), part },
      };
    }
  }

  // 4. Chiffre hors bloc sourcé qu'on ne sait pas retirer sans changer la forme de la sortie.
  const restes: string[] = extractClaims(texteNonSource(bodyHtml)).map((c) => c.sentence);
  const blocsSources = texteSource(bodyHtml);
  // Champs affichés hors du corps : titre, méta, extrait, réponse directe, point clé, avis d'expert.
  const expert = entree.output["expertQuote"];
  const champs: string[] = [
    entree.output["title"],
    entree.output["metaTitle"],
    entree.output["metaDescription"],
    entree.output["excerpt"],
    entree.output["directAnswer"],
    entree.output["tldr"],
    entree.output["keyTakeaway"],
    typeof expert === "object" && expert !== null
      ? (expert as Record<string, unknown>)["text"]
      : undefined,
  ]
    .filter((v): v is string => typeof v === "string")
    .map(texteNu);
  const faq = Array.isArray(entree.output["faq"]) ? (entree.output["faq"] as unknown[]) : [];
  for (const q of faq) {
    const r = typeof q === "object" && q !== null ? (q as Record<string, unknown>) : {};
    for (const k of ["answer", "a"]) if (typeof r[k] === "string") champs.push(texteNu(r[k]));
  }
  for (const champ of champs) {
    // Un chiffre de la réponse directe ou de la FAQ est toléré s'il figure dans un bloc sourcé.
    for (const c of extractClaims(champ))
      if (!blocsSources.includes(c.match)) restes.push(c.sentence);
  }
  const restantsNonSources = restes;
  if (restantsNonSources.length > 0) {
    return {
      action: "retenir",
      code: "chiffre-sans-source-irreparable",
      motif: `${restantsNonSources.length} chiffre(s) sans source hors paragraphe sourcé (titre, tableau, réponse directe ou FAQ)`,
      detail: { phrases: restantsNonSources.slice(0, 10) },
    };
  }

  // 5. Autorité invoquée sans source, avec ou sans chiffre : relecture humaine.
  const titres = [entree.output["title"], entree.output["metaTitle"]]
    .filter((v): v is string => typeof v === "string")
    .map(texteNu);
  const autorites = autoritesSansSource(
    bodyHtml,
    champs.filter((c) => !titres.includes(c)),
    urlsSources(bodyHtml, entree.output),
  );
  if (autorites.length > 0) {
    return {
      action: "retenir",
      code: "autorite-sans-source",
      motif: `${autorites.length} affirmation(s) d'autorité sans source : « ${(autorites[0] ?? "").slice(0, 280)} »`,
      detail: { phrases: autorites.slice(0, 10).map((p) => p.slice(0, 280)) },
    };
  }

  const sansAnnee = chiffresSourcesSansAnnee(bodyHtml);
  return {
    action: "publier",
    bodyHtml,
    phrasesRetirees: retirees,
    ...(sansAnnee.length > 0
      ? { signaux: sansAnnee.map((p) => `chiffre sourcé sans année : ${p}`) }
      : {}),
  };
}
