/**
 * Contrôles « avant publication » de l'audit AUDIT-PAGES-SEO-GEO (§ 6, lignes 1, 2, 5 et 7),
 * portés par B11 : titre, méta-description, réponse directe sans balise, résidus Markdown.
 * Déterministes, sans modèle ni réseau. Seuils alignés sur ceux que les générateurs demandent déjà
 * au modèle (titre 50-60, méta 140-160) avec un plancher plus bas : un article conforme passe.
 * Ni l'unicité du titre ni celle de la méta ne sont mesurables ici (elles demandent le corpus).
 */

import { nettoyer } from "../html";
import { META_LENGTH } from "../../shared/meta-length";
import type { ContenuPorte } from "../types";

/** `<title>` : fourchette canonique des générateurs (la page ajoute la marque ensuite). */
export const META_TITLE_MIN = META_LENGTH.metaTitle.min;
export const META_TITLE_MAX = META_LENGTH.metaTitle.max;
/** H1 : bornes larges (guide pilier 60-90, actualité 45-70, question du plan jusqu'à ~140). */
export const TITRE_MIN = 20;
export const TITRE_MAX = 150;
export const META_MIN = 120;
export const META_MAX = 160;

/** Types dont le titre et la méta sont ceux d'un article (même liste que les générateurs d'articles). */
const TYPES_ARTICLE: ReadonlySet<string> = new Set([
  "blog_article",
  "blog_from_keywords",
  "blog_from_title",
  "blog_from_rss",
  "comparison",
  "guide_pilier",
  "barometer_insight",
]);

const MARQUE = /axion[\s-]?ia(?:\.com)?/gi;
const FIN_DE_PHRASE = /[.!?»)"”]$/;
const MARKDOWN_TITRE_DEBUT = /^#{1,6}\s+\S/;
const MARKDOWN_GRAS = /\*\*[^*\s][^*]*\*\*|__[^_\s][^_]*__/;

function sansCode(html: string): string {
  return nettoyer(html).replace(/<(pre|code)\b[\s\S]*?<\/\1\s*>/gi, " ");
}

/** Raisons en français simple ; tableau vide = conforme. */
export function controlerHabillage(c: ContenuPorte): string[] {
  const raisons: string[] = [];

  if (TYPES_ARTICLE.has(c.contentType) && c.miseAJour !== true) {
    const titre = c.titre.trim();
    if (titre.length < TITRE_MIN || titre.length > TITRE_MAX) {
      raisons.push(
        `Le titre (H1) fait ${titre.length} caractères : il en faut de ${TITRE_MIN} à ${TITRE_MAX}.`,
      );
    }
    // Le `<title>` est `metaTitle` : longueur et marque se jugent là, pas sur le H1.
    const metaTitle = (c.champsSupplementaires.metaTitle ?? "").trim();
    if (metaTitle.length > 0) {
      if (metaTitle.length < META_TITLE_MIN || metaTitle.length > META_TITLE_MAX) {
        raisons.push(
          `Le titre de la page (metaTitle) fait ${metaTitle.length} caractères : il en faut de ${META_TITLE_MIN} à ${META_TITLE_MAX}.`,
        );
      }
      if ((metaTitle.match(MARQUE) ?? []).length > 0) {
        raisons.push("Le titre de la page répète la marque (la page l'ajoute déjà).");
      }
    }

    const meta = (c.metaDescription ?? "").trim();
    if (meta.length === 0) {
      raisons.push("La méta-description est absente.");
    } else if (meta.length < META_MIN || meta.length > META_MAX) {
      raisons.push(
        `La méta-description fait ${meta.length} caractères : il en faut de ${META_MIN} à ${META_MAX}.`,
      );
    } else if (!FIN_DE_PHRASE.test(meta)) {
      raisons.push(
        "La méta-description est coupée en cours de phrase (ni point ni fin de phrase).",
      );
    }
  }

  const reponse = c.directAnswer ?? "";
  if (
    /<[a-z/][^>]*>/i.test(reponse) ||
    MARKDOWN_GRAS.test(reponse) ||
    MARKDOWN_TITRE_DEBUT.test(reponse.trim())
  ) {
    raisons.push("La réponse directe contient des balises ou du Markdown : texte brut attendu.");
  }

  // Résidus Markdown : on lit le texte de chaque bloc, hors code (un `<pre>` peut montrer du Markdown).
  const blocs = sansCode(c.corpsHtml)
    .replace(/<\/(p|li|h[1-6]|div|td|th|blockquote)\s*>/gi, "$&\n")
    .replace(/<[^>]*>/g, "")
    .split("\n")
    .map((l) => l.trim());
  if (blocs.some((l) => MARKDOWN_TITRE_DEBUT.test(l) || MARKDOWN_GRAS.test(l))) {
    raisons.push("Résidus Markdown dans le texte (« # » ou « ** » restés tels quels).");
  }
  return raisons;
}
