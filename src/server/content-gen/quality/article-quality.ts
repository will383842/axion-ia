/**
 * Content Generator — Notation qualité centralisée (round 3 2026-06-18).
 *
 * Les ~10 générateurs dupliquaient le MÊME bloc de notation avec des valeurs
 * codées en dur qui sous-notaient TOUS les types :
 *   - contentKind: "article" (faux pour faq/guide/landing/comparison)
 *   - hasPersonManonJsonLd: false (or le rendu l'ajoute toujours)
 *   - h1/canonical/image non crédités (fournis par la PAGE, pas le body)
 *   - qualityScore = moyenne(seo, Flesch BRUT) (pénalise la densité B2B)
 *
 * Deux helpers SOURCE-UNIQUE, insérables sans casser le reste du générateur
 * (qui garde ses objets seo/readability pour le feedback/logging) :
 *   - articlePageSeoDefaults : à spreader dans l'appel computeSeoScore.
 *   - qualityFromScores       : la formule (lisibilité en bande B2B + doctrine).
 */
import { readabilityFitScore } from "./readability";
import { titreSourceLisible } from "../shared/sources-et-chapo";
import type { SeoScoreInput } from "./seo-score";
import { seoContentKind } from "../generators/seo-content-kind";

/**
 * Champs SEO « page-level » du rendu, MESURÉS et non plus accordés d'office :
 *  - contentKind dérivé du type (cible de longueur correcte) ;
 *  - canonical : posée seulement si le slug est valide (kebab-case non vide), car
 *    generateMetadata ne peut pas produire une URL exacte avec un slug vide ou
 *    mal formé ;
 *  - hasPageH1 : le body n'a pas de <h1> par design (sanitizer), la page rend le
 *    titre en <h1> ; le scorer vérifie que le titre n'est pas vide ;
 *  - image : AUCUNE image n'existe au moment de la notation (le héros est
 *    assigné au publish) : 0 compté, sauf si l'appelant mesure `images` ;
 *  - Person/auteur JSON-LD : l'auteur est émis par le gabarit de page
 *    (`auteurArticleJsonLd`), constante de rendu, créditée.
 */
export function articlePageSeoDefaults(
  slug: string,
  contentTypeSlug: string,
  images: { count: number; withAlt: number } = { count: 0, withAlt: 0 },
): Pick<
  SeoScoreInput,
  | "contentKind"
  | "hasPersonManonJsonLd"
  | "hasPageH1"
  | "canonical"
  | "imageCount"
  | "imagesWithAlt"
> {
  const slugValide = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  return {
    contentKind: seoContentKind(contentTypeSlug),
    hasPersonManonJsonLd: true,
    hasPageH1: true,
    ...(slugValide ? { canonical: `https://axion-ia.com/fr/blog/${slug}` } : {}),
    imageCount: images.count,
    imagesWithAlt: images.withAlt,
  };
}

/**
 * Net de sécurité titres (audit blog 2026-07-03) : borne un titre/metaTitle à
 * `max` caractères (défaut 60 — au-delà Google tronque en SERP), en coupant sur
 * une limite de mot et en retirant une ponctuation de séparation traînante
 * (« : », « — », « ,… »). Ne touche PAS à la casse : les noms propres FR
 * (« Aix-en-Provence », « Saint-Étienne ») doivent garder leurs majuscules ; la
 * sentence case et l'absence d'année en dur sont pilotées par le prompt PLAN.
 * SOURCE UNIQUE, à appeler après le parse du plan dans chaque générateur.
 *
 * Interdit pour un metaTitle ou un H1 neuf (règle titre unique, 21/12) : il sert
 * au contenu ancien et aux pages ville. Un titre neuf n'est jamais coupé.
 */
export function clampTitle(title: string, max = 60): string {
  const t = (title ?? "").trim();
  if (t.length <= max) return t;
  const garde = clampEnGardantLaFin(t, max);
  if (garde) return garde;
  let cut = t.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > max * 0.5) cut = cut.slice(0, lastSpace);
  return cut.replace(/[\s:—–,;.-]+$/u, "").trim();
}

/** Mots-outils qu'on ne laisse jamais pendre en fin de début de titre. */
export const MOTS_OUTILS: ReadonlySet<string> = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "un",
  "une",
  "et",
  "ou",
  "pour",
  "à",
  "a",
  "au",
  "aux",
  "en",
  "sur",
  "avec",
  "dans",
  "par",
  "votre",
  "vos",
  "notre",
  "nos",
  "d'",
  "l'",
]);

/**
 * Fin distinctive d'un titre : « … à Lyon », « … en Bretagne », « … — Nantes ».
 * C'est là que vit le nom de ville : la couper rend deux titres identiques.
 * Rend [début, jonction+fin] ou null si aucune fin repérable.
 */
function separerFinDistinctive(t: string): [string, string] | null {
  const PREP =
    /^(.*\S)(\s+(?:à|en|au|aux|sur|près de|autour de)\s+[\p{Lu}][^\s]*(?:[\s-]\p{Lu}[^\s]*)*)$/u;
  const sep = /^(.*\S)(\s+[—–:|-]\s+\S.*)$/u.exec(t);
  const prep = PREP.exec(t);
  if (sep) {
    const [, debutSep, queue] = sep as unknown as [string, string, string];
    // « … à Lyon : le guide » : la ville est avant le séparateur, la queue tombe.
    const avant = PREP.exec(debutSep);
    if (avant) return [avant[1]!, avant[2]!];
    // Queue gardée seulement si elle nomme un lieu (« — Nantes », « : à Nantes »).
    const queueLieu =
      /^\s+[—–:|-]\s+(?:(?:à|en|au|aux|sur|près de|autour de)\s+)?\p{Lu}[^\s.]*(?:[\s-]\p{Lu}[^\s.]*)*$/u;
    if (queueLieu.test(queue)) return [debutSep, queue];
    return prep ? [prep[1]!, prep[2]!] : null;
  }
  return prep ? [prep[1]!, prep[2]!] : null;
}

function clampEnGardantLaFin(t: string, max: number): string | null {
  const parts = separerFinDistinctive(t);
  if (!parts) return null;
  const [debut, fin] = parts;
  const finNette = fin;
  const place = max - finNette.length;
  // Fin trop longue, ou début qui ne garderait rien de lisible : ancien repli.
  if (place < 15) return null;
  if (debut.length <= place) return `${debut}${finNette}`;
  let cut = debut.slice(0, place);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace < 15) return null;
  cut = cut.slice(0, lastSpace);
  // Retire ponctuation traînante, puis tout mot-outil pendant.
  for (;;) {
    cut = cut.replace(/[\s:—–,;.-]+$/u, "");
    const dernier = cut.slice(cut.lastIndexOf(" ") + 1).toLowerCase();
    if (cut.includes(" ") && MOTS_OUTILS.has(dernier)) {
      cut = cut.slice(0, cut.lastIndexOf(" "));
      continue;
    }
    break;
  }
  if (cut.length < 15) return null;
  return `${cut}${finNette}`;
}

/**
 * qualityScore = moyenne(SEO, lisibilité FITNESS). La lisibilité Flesch brute
 * pénalisait le contenu IA B2B (dense par nature) ; readabilityFitScore crédite
 * pleinement une densité professionnelle (cf. readability.ts). -30 si la
 * doctrine échoue. SOURCE UNIQUE de la formule pour tous les générateurs.
 */
export function qualityFromScores(
  seoScore: number,
  readabilityRawScore: number,
  doctrinePassed: boolean,
): number {
  const base = Math.round((seoScore + readabilityFitScore(readabilityRawScore)) / 2);
  return doctrinePassed ? base : Math.max(0, base - 30);
}

/** Paramètres qui identifient la page elle-même (`?p=12`, `?id=3`, `?article=x`…). */
const PARAMETRES_IDENTIFIANTS = new Set([
  "p",
  "id",
  "article",
  "page_id",
  "post",
  "pid",
  "story",
  "newsid",
  "item",
  "docid",
  "doc",
]);

/**
 * Adresse comparable : sans `www.`, ancre, barre finale ni entité `&amp;`. La requête est perdue
 * (suivis `utm_*`…) SAUF quand elle désigne la page : chemin vide ou « / », ou paramètre identifiant
 * (`p`, `id`, `article`…). `site.fr/?p=1` et `site.fr/?p=2` sont deux pages.
 */
export function cleUrl(url: string): string {
  try {
    const u = new URL(url.trim().replace(/&amp;/gi, "&"));
    const chemin = u.pathname.replace(/\/+$/, "");
    const base = `${u.hostname.replace(/^www\./i, "").toLowerCase()}${chemin}`;
    const identifiants = [...u.searchParams.entries()]
      .filter(([k]) => PARAMETRES_IDENTIFIANTS.has(k.toLowerCase()))
      .map(([k, v]) => `${k.toLowerCase()}=${v}`)
      .sort();
    if (identifiants.length > 0) return `${base}?${identifiants.join("&")}`;
    if (chemin === "" && u.search !== "") {
      const toutes = [...u.searchParams.entries()]
        .filter(([k]) => !/^(utm_|fbclid$|gclid$)/i.test(k))
        .map(([k, v]) => `${k}=${v}`)
        .sort();
      if (toutes.length > 0) return `${base}?${toutes.join("&")}`;
    }
    return base;
  } catch {
    return url.trim().toLowerCase();
  }
}

/** Options de la liste « Sources ». */
export interface OptionsSources {
  /**
   * Les `links` passés sont des sources RÉELLEMENT LUES (faits du collecteur, `article.sources`) :
   * toutes sont gardées, même sans `href` dans le corps. Le filtre `href` ne vaut que pour le
   * catalogue (liens posés par la plateforme, jamais lus).
   */
  readonly toutesLues?: boolean;
}

/** Adresses http(s) citées dans le corps (attribut href), hors section « Sources » déjà posée. */
function urlsCiteesDansLeCorps(bodyHtml: string): Set<string> {
  const sansSources = bodyHtml.replace(
    /<section\b[^>]*\bid=["']sources-axion["'][^>]*>[\s\S]*?<\/section>/gi,
    "",
  );
  const cites = new Set<string>();
  const re = /<a\b[^>]*\bhref=["'](https?:\/\/[^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sansSources)) !== null) cites.add(cleUrl(m[1]!));
  return cites;
}

/**
 * Liste « Sources » = ce qui est réellement lu ET cité, jamais du remplissage (relecture du
 * 2026-12-21 : Cnam, France Compétences, DARES, AFNOR posés sur tous les articles, sans rapport
 * avec le texte, pendant que la vraie source de l'actualité ou l'étude citée manquait).
 * - la source principale (page de l'actualité lue) vient en premier ;
 * - un lien du catalogue n'est gardé que si le corps le cite (href) ; avec `toutesLues`, les liens
 *   sont des sources réellement lues et sont tous gardés ;
 * - dédoublonné par page ; sans source retenue, aucune section n'est posée.
 */
export function sourcesReellementCitees(
  bodyHtml: string,
  links: ReadonlyArray<{ url: string; title: string }>,
  sourcePrincipale?: { url: string; title?: string | null } | null,
  options?: OptionsSources,
): Array<{ url: string; title: string }> {
  const cites = urlsCiteesDansLeCorps(bodyHtml);
  const vus = new Set<string>();
  const out: Array<{ url: string; title: string }> = [];
  const ajouter = (url: string, title: string | null | undefined) => {
    if (!/^https?:\/\//i.test(url.trim())) return;
    const cle = cleUrl(url);
    if (vus.has(cle)) return;
    vus.add(cle);
    out.push({ url: url.trim(), title: title ?? "" });
  };
  if (sourcePrincipale) ajouter(sourcePrincipale.url, sourcePrincipale.title);
  for (const l of links ?? []) {
    if (options?.toutesLues || cites.has(cleUrl(l.url))) ajouter(l.url, l.title);
  }
  return out;
}

/**
 * Pose la section « Sources » : uniquement les sources réellement lues et citées (voir
 * `sourcesReellementCitees`). Idempotent (no-op si déjà une section ou aucune source retenue).
 */
export function appendSourcesSection(
  bodyHtml: string,
  links: ReadonlyArray<{ url: string; title: string }>,
  sourcePrincipale?: { url: string; title?: string | null } | null,
  options?: OptionsSources,
): string {
  if (/id="sources-axion"/.test(bodyHtml)) return bodyHtml; // déjà injecté
  const retenues = sourcesReellementCitees(bodyHtml, links, sourcePrincipale, options);
  if (retenues.length === 0) return bodyHtml;
  const items = retenues
    .slice(0, 6)
    .map(
      (l) =>
        `<li><a href="${l.url}" target="_blank" rel="noopener noreferrer">${titreSourceLisible(l.title, l.url)}</a></li>`,
    )
    .join("");
  return `${bodyHtml}\n<section id="sources-axion"><h2>Sources</h2><ul>${items}</ul></section>`;
}
