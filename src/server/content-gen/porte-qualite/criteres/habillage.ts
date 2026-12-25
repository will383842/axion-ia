/**
 * Contrôles « avant publication » de l'audit AUDIT-PAGES-SEO-GEO (§ 6, lignes 1, 2, 5 et 7),
 * portés par B11 : titre, méta-description, réponse directe sans balise, résidus Markdown.
 * Déterministes, sans modèle ni réseau. Les titres (H1 de 45 à 70, metaTitle de 38 à 45) suivent la
 * règle de titre unique (`shared/titre-unique.ts`) et se jugent sur les 21 types ; la méta-description
 * (acceptée de 110 à 160 caractères, cible du générateur 140-160) reste jugée sur les 7 types d'article.
 * Ni l'unicité du titre ni celle de la méta ne sont mesurables ici (elles demandent le corpus).
 */

import { TYPES_MOT_CLE_EN_SORTIE } from "../../queue/mot-cle-du-job";
import { nettoyer } from "../html";
import { META_LENGTH } from "../../shared/meta-length";
import {
  LONGUEUR_TITRE,
  TYPES_TITRE_UNIQUE,
  verifierH1,
  codesDoctrineTitre,
  verifierMetaTitre,
  type DefautMetaTitre,
} from "../../shared/titre-unique";
import type { ContenuPorte } from "../types";

/** `<title>` : fourchette canonique des générateurs (la page ajoute la marque ensuite). */
export const META_TITLE_MIN = META_LENGTH.metaTitle.min;
export const META_TITLE_MAX = META_LENGTH.metaTitle.max;
/** H1 : règle de titre unique, 45 à 70 caractères pour les 21 types. */
export const TITRE_MIN = LONGUEUR_TITRE.h1.min;
export const TITRE_MAX = LONGUEUR_TITRE.h1.max;
/** Méta-description acceptée : 110 à 160 caractères, bornes incluses (la cible 140-160 reste celle du générateur). */
export const META_MIN = 110;
export const META_MAX = 160;

/** Types dont la méta-description est celle d'un article (même liste que les générateurs d'articles). */
const TYPES_ARTICLE: ReadonlySet<string> = new Set([
  "blog_article",
  "blog_from_keywords",
  "blog_from_title",
  "blog_from_rss",
  "comparison",
  "guide_pilier",
  "barometer_insight",
]);

const FIN_DE_PHRASE = /[.!?…»)"”]$/;
const MARKDOWN_TITRE_DEBUT = /^#{1,6}\s+\S/;
const MARKDOWN_GRAS = /\*\*[^*\s][^*]*\*\*|__[^_\s][^_]*__/;

function sansCode(html: string): string {
  return nettoyer(html).replace(/<(pre|code)\b[\s\S]*?<\/\1\s*>/gi, " ");
}

/** Fragment du motif « doctrine » du titre de page : B11 le classe en FOND (jamais dérogeable). */
export const MARQUE_DOCTRINE_TITRE = "enfreint la doctrine";

function motifMetaTitre(d: DefautMetaTitre, metaTitle: string): string {
  switch (d) {
    case "vide":
      return "metaTitle à rédiger (aucun titre de page fourni).";
    case "longueur":
      return `Le titre de la page (metaTitle) fait ${metaTitle.length} caractères : il en faut de ${META_TITLE_MIN} à ${META_TITLE_MAX}.`;
    case "marque":
      return "Le titre de la page répète la marque (la page l'ajoute déjà).";
    case "points_suspension":
      return "Le titre de la page se termine par des points de suspension : à reformuler.";
    case "fin_mot_outil": {
      const dernier =
        metaTitle
          .replace(/[\s.,;:!?…»)"'’]+$/u, "")
          .split(/\s+/)
          .pop() ?? "";
      return `Le titre de la page se termine sur « ${dernier} » : à reformuler.`;
    }
    case "mot_cle_loin":
      return "Le mot-clé principal n'est pas dans les 3 premiers mots du titre de la page.";
    case "doctrine":
      return `Le titre de la page ${MARQUE_DOCTRINE_TITRE} (promesse de résultat ou mot fort).`;
  }
}

/** Raisons en français simple ; tableau vide = conforme. */
export function controlerHabillage(c: ContenuPorte): string[] {
  return controlerHabillageDetail(c).map((r) => r.raison);
}

/** Défauts du metaTitle LÉGERS (notés, jamais bloquants) : C46, ordre du 21/12. */
const DEFAUTS_META_TITRE_LEGERS: ReadonlySet<DefautMetaTitre> = new Set<DefautMetaTitre>([
  "longueur",
  "marque",
  "points_suspension",
  "fin_mot_outil",
  "mot_cle_loin",
]);

/**
 * Même contrôle que `controlerHabillage`, chaque raison marquée `legere` (C46) : longueurs du H1,
 * du metaTitle et de la méta-description, méta coupée, mot-clé loin, marque répétée, fin sur un mot
 * outil, points de suspension = LÉGERS. Tout le reste (H1 ou metaTitle absent, rejet, doctrine,
 * méta absente, réponse directe balisée, résidus Markdown) reste bloquant.
 */
export function controlerHabillageDetail(
  c: ContenuPorte,
): Array<{ raison: string; legere: boolean }> {
  const detail: Array<{ raison: string; legere: boolean }> = [];
  const noter = (raison: string, legere = false) => {
    detail.push({ raison, legere });
  };

  // Titres : les 21 types. Un refresh (`miseAJour`) garde ses titres.
  if (
    TYPES_TITRE_UNIQUE.includes(c.contentType as (typeof TYPES_TITRE_UNIQUE)[number]) &&
    c.miseAJour !== true
  ) {
    const titre = c.titre.trim();
    for (const d of verifierH1(titre)) {
      noter(
        d === "vide"
          ? "Le titre (H1) est absent."
          : d === "longueur"
            ? `Le titre (H1) fait ${titre.length} caractères : il en faut de ${TITRE_MIN} à ${TITRE_MAX}.`
            : "Le titre (H1) se termine par des points de suspension : à reformuler.",
        d === "longueur" || d === "points_suspension",
      );
    }
    // Le `<title>` est `metaTitle` : longueur, marque et fin de phrase se jugent là, pas sur le H1.
    // Le mot-clé n'est contrôlé que s'il a été fourni par le générateur (jamais le repli sur le titre).
    const metaTitle = (c.champsSupplementaires.metaTitle ?? "").trim();
    // Seuls les types dont la sortie porte un VRAI mot-clé (TYPES_MOT_CLE_EN_SORTIE) sont jugés :
    // ailleurs `primaryKeyword` est la question, le sujet ou le titre imposé, et le générateur ne
    // l'a jamais visé dans le metaTitle.
    const motCle =
      c.motCle && c.motCle.trim() !== titre && TYPES_MOT_CLE_EN_SORTIE.has(c.contentType)
        ? c.motCle
        : undefined;
    const rejet = (c.champsSupplementaires.metaTitleRejet ?? "").trim();
    if (!metaTitle && rejet) {
      // Aucun candidat retenu : le vrai motif du refus, pas « à rédiger ».
      noter(rejet);
    } else {
      for (const d of verifierMetaTitre(metaTitle, { motCle })) {
        noter(motifMetaTitre(d, metaTitle), DEFAUTS_META_TITRE_LEGERS.has(d));
      }
      if (metaTitle && codesDoctrineTitre(metaTitle).length > 0)
        noter(motifMetaTitre("doctrine", metaTitle));
    }
  }

  if (TYPES_ARTICLE.has(c.contentType) && c.miseAJour !== true) {
    const meta = (c.metaDescription ?? "").trim();
    if (meta.length === 0) {
      noter("La méta-description est absente.");
    } else if (meta.length < META_MIN || meta.length > META_MAX) {
      noter(
        `La méta-description fait ${meta.length} caractères : il en faut de ${META_MIN} à ${META_MAX}.`,
        true,
      );
    } else if (!FIN_DE_PHRASE.test(meta)) {
      noter("La méta-description est coupée en cours de phrase (ni point ni fin de phrase).", true);
    }
  }

  const reponse = c.directAnswer ?? "";
  if (
    /<[a-z/][^>]*>/i.test(reponse) ||
    MARKDOWN_GRAS.test(reponse) ||
    MARKDOWN_TITRE_DEBUT.test(reponse.trim())
  ) {
    noter("La réponse directe contient des balises ou du Markdown : texte brut attendu.");
  }

  // Résidus Markdown : on lit le texte de chaque bloc, hors code (un `<pre>` peut montrer du Markdown).
  const blocs = sansCode(c.corpsHtml)
    .replace(/<\/(p|li|h[1-6]|div|td|th|blockquote)\s*>/gi, "$&\n")
    .replace(/<[^>]*>/g, "")
    .split("\n")
    .map((l) => l.trim());
  if (blocs.some((l) => MARKDOWN_TITRE_DEBUT.test(l) || MARKDOWN_GRAS.test(l))) {
    noter("Résidus Markdown dans le texte (« # » ou « ** » restés tels quels).");
  }
  return detail;
}
