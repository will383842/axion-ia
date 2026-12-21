/**
 * Contrôle SEO AVANT publication, bloquant et indépendant de tout drapeau (audit SEO/GEO § 6,
 * contrôles 1, 2, 5, 6 ; défaut P5). Fonction PURE : elle juge les métas finales et le corps, ne
 * corrige rien. Les contrôles plus fins (réponse directe, sources, maillage) restent dans la porte
 * qualité ; ceux-ci sont les minima qu'aucune page ne doit franchir en défaut.
 */

import { keywordPresentInText } from "../shared/keyword-match";
import { META_LENGTH } from "../shared/meta-length";
import { LONGUEUR_TITRE, TYPES_TITRE_UNIQUE } from "../shared/titre-unique";

/** metaTitle sans la marque : 38 à 45 caractères (règle de titre unique, 21 types). */
export const META_TITRE_MIN = META_LENGTH.metaTitle.min;
export const META_TITRE_MAX = META_LENGTH.metaTitle.max;
export const META_DESCRIPTION_MIN = 110;
export const META_DESCRIPTION_MAX = 160;
export const H2_MIN = 3;
export const H2_MAX = 8;
/** Guide pilier : 8 à 15 sections (plafond dur du générateur, `guide-pilier.ts`). */
export const H2_MAX_GUIDE_PILIER = 15;

/**
 * Types dont le titre, la méta et le plan sont ceux d'un article : même liste que la porte (B11,
 * `criteres/habillage.ts`), seule à garantir en amont la méta-description (120-160) et le plan. Les
 * autres types n'ont aucune consigne de plan ni de méta-description : les y bloquer retiendrait à tort
 * des pages que rien en amont ne rend conformes. Le TITRE (longueur et mot-clé du metaTitle) est jugé
 * sur les 21 types (`TYPES_TITRE_UNIQUE`).
 */
const TYPES_ARTICLE: ReadonlySet<string> = new Set([
  "blog_article",
  "blog_from_keywords",
  "blog_from_title",
  "blog_from_rss",
  "comparison",
  "guide_pilier",
  "barometer_insight",
]);

export type CodeSeoAvantPublication =
  | "meta-titre-longueur"
  | "meta-titre-marque"
  | "meta-titre-mot-cle"
  | "meta-description-longueur"
  | "h1-dans-le-corps"
  | "residu-markdown"
  | "h2-hors-bornes";

export interface EcartSeoAvantPublication {
  readonly code: CodeSeoAvantPublication;
  readonly detail: string;
}

export interface EntreeSeoAvantPublication {
  readonly contentType: string;
  /** Titre (H1) de l'article : un « mot-clé » qui n'est que le titre imposé n'est pas jugé. */
  readonly title?: string | null;
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly bodyHtml: string;
  readonly motCle: string | null;
  /** Rafraîchissement d'un article en ligne : il garde son titre (exempté du 38-45, comme `miseAJour` de la porte). */
  readonly miseAJour?: boolean | undefined;
}

const norme = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const TITRES_HORS_COMPTE = /^(sources?|faq|questions? fr[ée]quentes|foire aux questions)\b/i;

/**
 * Vrai si le mot-clé figure dans le titre : en entier, ou tous ses mots de 4 lettres et plus (au
 * pluriel près), ou selon `keywordPresentInText`, la règle des générateurs et de `preparerMetas`
 * (« intelligence artificielle » ⇄ « IA »). Le contrôle ne doit jamais être plus strict qu'elles.
 */
export function titreContientMotCle(titre: string, motCle: string): boolean {
  const t = norme(titre);
  const k = norme(motCle).trim();
  if (k === "" || t.includes(k) || keywordPresentInText(motCle, titre)) return true;
  const mots = k.split(/[^a-z0-9]+/).filter((m) => m.length >= 4);
  return mots.length > 0 && mots.every((m) => t.includes(m.slice(0, Math.max(4, m.length - 2))));
}

const cle = (s: string): string =>
  norme(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Un « mot-clé » qui est le titre imposé (contrat de `blog_from_title`, plan 365 : `primaryKeyword`
 * = la question) ou qui dépasse la longueur d'un metaTitle ne peut pas tenir dans 30-60 caractères :
 * le juger retiendrait presque tous ces articles (mesuré : 356 sujets du plan 365 sur 365).
 */
export function motCleJugeable(motCle: string | null | undefined, title?: string | null): boolean {
  const k = cle(motCle ?? "");
  if (k === "" || k.length > LONGUEUR_TITRE.titleAffiche.max) return false;
  return !title || k !== cle(title);
}

export function controlerSeoAvantPublication(
  e: EntreeSeoAvantPublication,
): ReadonlyArray<EcartSeoAvantPublication> {
  const ecarts: EcartSeoAvantPublication[] = [];
  const article = TYPES_ARTICLE.has(e.contentType);
  const titreUnique = TYPES_TITRE_UNIQUE.includes(
    e.contentType as (typeof TYPES_TITRE_UNIQUE)[number],
  );
  const mt = e.metaTitle.trim();
  if (
    titreUnique &&
    e.miseAJour !== true &&
    (mt.length < META_TITRE_MIN || mt.length > META_TITRE_MAX)
  )
    ecarts.push({
      code: "meta-titre-longueur",
      detail: `metaTitle de ${mt.length} caractères (${META_TITRE_MIN}-${META_TITRE_MAX})`,
    });
  if (/axion-ia/i.test(mt))
    ecarts.push({
      code: "meta-titre-marque",
      detail: "la marque est ajoutée par le gabarit, pas par le metaTitle",
    });
  if (
    titreUnique &&
    e.motCle &&
    mt !== "" &&
    motCleJugeable(e.motCle, e.title) &&
    !titreContientMotCle(mt, e.motCle)
  )
    ecarts.push({
      code: "meta-titre-mot-cle",
      detail: `metaTitle sans le mot-clé « ${e.motCle} »`,
    });

  const md = e.metaDescription.trim();
  if (article && (md.length < META_DESCRIPTION_MIN || md.length > META_DESCRIPTION_MAX))
    ecarts.push({
      code: "meta-description-longueur",
      detail: `méta-description de ${md.length} caractères (${META_DESCRIPTION_MIN}-${META_DESCRIPTION_MAX})`,
    });

  // Hors article : `qa_derived` porte VOLONTAIREMENT son H1 (la question) dans le corps.
  if (article && /<h1\b/i.test(e.bodyHtml))
    ecarts.push({ code: "h1-dans-le-corps", detail: "un H1 reste dans le corps" });
  // Hors `<pre>`/`<code>` (« # commentaire », « **kwargs ») et `<script>`/`<style>` (JSON-LD).
  // Le « # » doit être suivi d'un espace sur la même ligne : un « # » isolé n'est pas un titre.
  const brut = e.bodyHtml
    .replace(/<(pre|code|script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]+>/g, "\n");
  if (/^[ \t]*#{1,6}[ \t]+\S/m.test(brut) || /\*\*[^*\n]+\*\*/.test(brut))
    ecarts.push({
      code: "residu-markdown",
      detail: "résidu Markdown (« # » ou « ** ») dans le corps",
    });

  // Une actualité reprise d'un flux peut être courte : le décompte des H2 ne vise que le blog.
  if (article && e.contentType !== "blog_from_rss") {
    const h2 = [...e.bodyHtml.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)]
      .map((m) => m[1]!.replace(/<[^>]+>/g, "").trim())
      .filter((t) => t !== "" && !TITRES_HORS_COMPTE.test(t));
    const max = e.contentType === "guide_pilier" ? H2_MAX_GUIDE_PILIER : H2_MAX;
    if (h2.length < H2_MIN || h2.length > max)
      ecarts.push({
        code: "h2-hors-bornes",
        detail: `${h2.length} H2 (${H2_MIN}-${max} hors Sources et FAQ)`,
      });
  }
  return ecarts;
}
