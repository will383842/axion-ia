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
 *  4. Chiffre qui subsiste hors d'un bloc sourcé (titre, tableau, réponse directe, FAQ) : RETENU,
 *     car le texte n'est pas modifiable sans changer la forme de la sortie. Une réduction de plus
 *     de 20 % du texte par les suppressions retient aussi l'article (trop de contenu inventé).
 */

import { detectHallucinations } from "@/data/external-links/helpers";
import {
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
  | "trop-de-phrases-retirees";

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
    }
  | {
      readonly action: "retenir";
      readonly code: CodeFaitsAvantPublication;
      readonly motif: string;
      readonly detail: Readonly<Record<string, unknown>>;
    };

/** Affirmations CHIFFRÉES seulement : une simple attribution (« selon … ») n'est pas un chiffre. */
const extractClaims = (texte: string) =>
  extraireToutesAffirmations(texte).filter((c) => c.kind !== "attribution");

const texteNu = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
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

/** Retire des paragraphes `<p>` / `<li>` non sourcés les phrases qui portent un chiffre. */
export function retirerPhrasesChiffreesSansSource(bodyHtml: string): {
  readonly bodyHtml: string;
  readonly retirees: string[];
} {
  const retirees: string[] = [];
  const corps = bodyHtml.replace(
    /<(p|li)(\s[^>]*)?>([\s\S]*?)<\/\1>/g,
    (bloc, balise: string, attrs: string | undefined, contenu: string) => {
      if (aUnLienCatalogue(contenu)) return bloc;
      const gardees: string[] = [];
      for (const phrase of phrasesAvecHtml(contenu)) {
        if (aUneAffirmationChiffree(texteNu(phrase))) retirees.push(texteNu(phrase).slice(0, 280));
        else gardees.push(phrase);
      }
      if (gardees.length === phrasesAvecHtml(contenu).length) return bloc;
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
  const titre = lire("rssTitle");
  const resume = lire("rssContent") || lire("rssDescription");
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
  const champs: string[] = [entree.output["directAnswer"], entree.output["tldr"]]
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

  return { action: "publier", bodyHtml, phrasesRetirees: retirees };
}
