/**
 * Content Generator — SEO score déterministe /100 (§ 10.2 master prompt v1.7).
 *
 * Sprint 1 Day 3 AGT-E. 13 critères pondérés. V1 = règles déterministes (pas ML).
 *
 * Grille (sum = 100) :
 * - Title 50-60 chars                        : 10
 * - Meta description 140-160 chars           : 10
 * - H1 unique présent                        : 8
 * - 3-8 H2 + structure stricte               : 10
 * - Primary keyword dans title + H1 + body 3+: 12
 * - Direct answer 40-60 mots (= critère B08)  : 8
 * - FAQ 4+ items                             : 8
 * - Internal links 3+                        : 6
 * - Word count ≥ 800 (article) / 2000 (guide): 10
 * - Image avec alt + caption                 : 6
 * - Sources/citations 1+ (intent info)       : 6
 * - Canonical URL absolute                   : 3
 * - JSON-LD Person Manon référencé           : 3
 */

import type { SearchIntent } from "../../../../prisma/generated/client";
import {
  equipeEditorialeActive,
  type EnvEquipeEditoriale,
} from "../fact-check/equipe-editoriale-drapeau";
import {
  detecterPassagesCitables,
  extraireBlocs,
  PASSAGES_CITABLES_MIN,
} from "./passages-citables";
import { normaliserTitre } from "./outline-validator";

export interface SeoScoreInput {
  readonly title: string;
  readonly metaDescription: string;
  readonly bodyHtml: string;
  readonly bodyText: string;
  /**
   * Texte rendu EN PLUS du body : réponses FAQ + directAnswer + keyTakeaway.
   * Compté par `scoreWordCount` car la page les rend (contenu indexable Google).
   * Sans ce champ, seul `bodyText` est compté (rétrocompat).
   */
  readonly auxBodyText?: string;
  readonly directAnswer?: string;
  readonly faqCount?: number;
  readonly internalLinkCount?: number;
  readonly imageCount?: number;
  readonly imagesWithAlt?: number;
  readonly imagesWithCaption?: number;
  readonly citationCount?: number;
  readonly canonical?: string;
  readonly hasPersonManonJsonLd?: boolean;
  /**
   * Équipe éditoriale (interrupteur allumé seulement) : l'auteur actuellement affiché
   * (Organization « plume IA », ancre `#person`) satisfait le critère d'auteur, au lieu de
   * exiger une personne précise. Sans effet interrupteur éteint.
   */
  readonly hasAuteurActuelJsonLd?: boolean;
  /**
   * Le contenu est rendu dans une page qui fournit le <h1> au niveau page (le
   * titre de l'article), le body n'en contient pas par design (sanitizer FORBID
   * h1). Quand true, on crédite le H1 + le mot-clé-dans-H1 (le titre EST le h1).
   * Corrige le mismatch body-scorer vs page réelle pour les articles content-gen.
   */
  readonly hasPageH1?: boolean;
  readonly primaryKeyword?: string;
  /** Articles de blog seulement : 1 occurrence du mot-clé dans le corps suffit (sinon 3). */
  readonly motCleNaturel?: boolean;
  readonly searchIntent?: SearchIntent;
  /** Type de contenu pour ajuster seuils (article/guide). */
  readonly contentKind?: "article" | "guide" | "landing" | "faq" | "comparison" | "news";
}

export interface SeoScoreResult {
  readonly score: number;
  readonly breakdown: ReadonlyArray<{
    criterion: string;
    max: number;
    got: number;
    reason?: string;
  }>;
  readonly intentAligned: boolean;
}

function scoreTitle(title: string): { got: number; reason?: string } {
  const len = title.length;
  if (len >= 50 && len <= 60) return { got: 10 };
  if (len >= 45 && len <= 70) return { got: 7, reason: `Title ${len} chars (cible 50-60)` };
  return { got: 3, reason: `Title ${len} chars trop court/long` };
}

function scoreMetaDescription(meta: string): { got: number; reason?: string } {
  const len = meta.length;
  if (len >= 140 && len <= 160) return { got: 10 };
  if (len >= 120 && len <= 180) return { got: 7, reason: `Meta ${len} chars (cible 140-160)` };
  return { got: 3, reason: `Meta ${len} chars trop court/long` };
}

function scoreH1Unique(
  html: string,
  hasPageH1?: boolean,
  title?: string,
): { got: number; reason?: string } {
  // Articles content-gen : le titre est rendu en <h1> au niveau page, le body
  // n'a pas de h1 (sanitizer FORBID). On crédite le h1 page-level garanti.
  // Mesuré : le H1 de page EST le titre ; il n'existe que si le titre n'est pas vide.
  if (hasPageH1 && (html.match(/<h1[\s>]/gi)?.length ?? 0) === 0) {
    return title !== undefined && title.trim().length === 0
      ? { got: 0, reason: "Titre vide : le H1 de page serait vide" }
      : { got: 8 };
  }
  const h1Matches = html.match(/<h1[\s>]/gi) ?? [];
  if (h1Matches.length === 1) return { got: 8 };
  if (h1Matches.length === 0) return { got: 0, reason: "Pas de H1" };
  return { got: 3, reason: `${h1Matches.length} H1 trouvés (cible 1)` };
}

/**
 * H2 comptés pour la limite : le H2 « Sources » posé d'office en fin d'article n'en fait pas
 * partie. Seul le DERNIER H2 peut être exclu : un « Sources » ailleurs (ou répété) compte.
 */
export function compterH2HorsSources(html: string): number {
  const textes = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2\s*>/gi)].map((m) =>
    (m[1] ?? "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase(),
  );
  const n = (html.match(/<h2[\s>]/gi) ?? []).length;
  return textes.length > 0 && textes[textes.length - 1] === "sources" ? n - 1 : n;
}

function scoreH2Structure(html: string): { got: number; reason?: string } {
  const h2Count = compterH2HorsSources(html);
  if (h2Count >= 3 && h2Count <= 8) return { got: 10 };
  if (h2Count >= 2 && h2Count <= 10) return { got: 7, reason: `${h2Count} H2 (cible 3-8)` };
  return { got: 3, reason: `${h2Count} H2 hors cible 3-8` };
}

/** Échappe les métacaractères : un mot-clé comme « c++ » ou « ia (b2b) » ne doit jamais être une RegExp. */
export function echapperRegExp(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function scorePrimaryKeyword(
  bodyText: string,
  title: string,
  primaryKeyword: string | undefined,
  hasPageH1?: boolean,
  motCleNaturel?: boolean,
): { got: number; reason?: string } {
  if (!primaryKeyword) return { got: 0, reason: "primaryKeyword absent" };
  const kw = primaryKeyword.toLowerCase();
  const inTitle = title.toLowerCase().includes(kw);
  // Pour content-gen, le titre EST le <h1> de la page → on teste le titre.
  const inH1 = hasPageH1
    ? title.toLowerCase().includes(kw)
    : (/<h1[^>]*>([^<]*)</.exec(bodyText.toLowerCase())?.[1]?.includes(kw) ?? false);
  const bodyMatches = (bodyText.toLowerCase().match(new RegExp(echapperRegExp(kw), "g")) ?? [])
    .length;
  let score = 0;
  if (inTitle) score += 4;
  if (inH1) score += 4;
  // R3 : articles de blog seulement (motCleNaturel) : le mot-clé apparaît naturellement, une
  // occurrence suffit. Les autres types gardent 3 occurrences.
  if (bodyMatches >= (motCleNaturel ? 1 : 3)) score += 4;
  return {
    got: Math.min(12, score),
    reason: `KW '${kw}' title=${inTitle} h1=${inH1} body=${bodyMatches}×`,
  };
}

function scoreDirectAnswer(directAnswer: string | undefined): { got: number; reason?: string } {
  if (!directAnswer) return { got: 0, reason: "Pas de direct answer" };
  const wordCount = directAnswer.split(/\s+/).filter((w) => w.length > 0).length;
  if (wordCount >= 40 && wordCount <= 60) return { got: 8 };
  if (wordCount >= 30 && wordCount <= 100)
    return { got: 5, reason: `${wordCount} mots (cible 40-60)` };
  return { got: 2, reason: `${wordCount} mots hors cible 40-60` };
}

function scoreFaq(faqCount: number | undefined): { got: number; reason?: string } {
  const n = faqCount ?? 0;
  if (n >= 4) return { got: 8 };
  if (n >= 2) return { got: 4, reason: `${n} FAQ (cible 4+)` };
  return { got: 0, reason: `${n} FAQ — au moins 4 attendues` };
}

function scoreInternalLinks(count: number | undefined): { got: number; reason?: string } {
  const n = count ?? 0;
  if (n >= 3) return { got: 6 };
  if (n >= 1) return { got: 3, reason: `${n} liens internes (cible 3+)` };
  return { got: 0, reason: "Pas de liens internes" };
}

function scoreWordCount(
  bodyText: string,
  kind: SeoScoreInput["contentKind"],
  auxBodyText?: string,
): { got: number; reason?: string } {
  // CORRECTIF MESURE 2026-06-25 : le scorer ne comptait que `bodyText` (le body
  // HTML strippé), alors que la page REND aussi le directAnswer, les 8 réponses
  // FAQ et le keyTakeaway — ~430 mots de contenu indexable que Google voit et
  // que `bodyText` ignore. Un article au body 390 + 8 FAQ denses rend ~870 mots
  // mais était noté 0/10 (« trop court ») sur 390 → seoScore plombé → quality
  // sous le seuil 75 → needs_review à tort. On compte donc le contenu réellement
  // rendu (body + aux). Rétrocompatible : sans `auxBodyText`, comportement inchangé.
  const fullText = auxBodyText ? `${bodyText} ${auxBodyText}` : bodyText;
  const words = fullText.split(/\s+/).filter((w) => w.length > 0).length;
  // Cible de longueur par type : un guide pilier est long, une FAQ géo est
  // volontairement plus concise (intro + Q/R). Sans le cas "faq", les FAQ
  // étaient notées sur la cible article (800) → 0 pt malgré une longueur
  // appropriée à leur format. Idem "news" (digest RSS d'actualité) : conçu
  // court (≈550 mots, calé sur la matière source) — le noter sur 800 le
  // pénalisait à tort (même classe de correctif que "faq" 2026-06-17).
  const target =
    kind === "guide"
      ? 2000
      : kind === "landing"
        ? 1500
        : kind === "faq"
          ? 600
          : kind === "news"
            ? 550
            : 800;
  if (words >= target) return { got: 10 };
  if (words >= target * 0.7) return { got: 5, reason: `${words} mots (cible ${target}+)` };
  return { got: 0, reason: `${words} mots — trop court (cible ${target}+)` };
}

function scoreImages(input: SeoScoreInput): { got: number; reason?: string } {
  const total = input.imageCount ?? 0;
  if (total === 0) return { got: 0, reason: "Pas d'image" };
  const withAlt = input.imagesWithAlt ?? 0;
  const withCaption = input.imagesWithCaption ?? 0;
  let score = 0;
  if (withAlt === total) score += 3;
  if (withCaption >= 1) score += 3;
  return { got: score, reason: `${total} images, alt=${withAlt}, caption=${withCaption}` };
}

function scoreCitations(
  count: number | undefined,
  intent: SearchIntent | undefined,
): { got: number; reason?: string } {
  const n = count ?? 0;
  if (intent === "informational") {
    if (n >= 3) return { got: 6 };
    if (n >= 1) return { got: 3, reason: `${n} citations (cible 3+ pour intent informational)` };
    return { got: 0, reason: "Intent informational sans citation" };
  }
  return { got: n >= 1 ? 6 : 4 };
}

function scoreCanonical(canonical: string | undefined): { got: number; reason?: string } {
  if (!canonical) return { got: 0, reason: "Canonical absent" };
  if (/^https:\/\/axion-ia\.com\/[^\s]*[^\s/]$/.test(canonical) && !canonical.endsWith("/blog/"))
    return { got: 3 };
  return { got: 1, reason: "Canonical pas en https://axion-ia.com/" };
}

function scorePersonManon(has: boolean | undefined): { got: number; reason?: string } {
  if (has) return { got: 3 };
  return { got: 0, reason: "Person Manon JSON-LD manquant" };
}

/**
 * Vérifie l'alignement structurel avec l'intent recherche (§ 26.3).
 * Retourne true si tous les critères de l'intent sont satisfaits.
 */
function checkIntentAlignment(input: SeoScoreInput): boolean {
  const intent = input.searchIntent;
  if (!intent) return true;
  switch (intent) {
    case "transactional": {
      // Doit avoir CTA primary dans la 1ʳᵉ moitié
      const firstHalf = input.bodyHtml.slice(0, input.bodyHtml.length / 2);
      return /class="[^"]*\bbtn[-_]primary\b/.test(firstHalf);
    }
    case "local":
      // Doit avoir LocalBusiness JSON-LD + meta geo
      return /LocalBusiness/.test(input.bodyHtml) && /geo\.region/.test(input.bodyHtml);
    case "informational":
      // Doit avoir ≥ 3 citations
      return (input.citationCount ?? 0) >= 3;
    case "commercial_investigation":
      // Doit avoir <table> comparatif
      return /<table[\s>]/i.test(input.bodyHtml);
    case "navigational":
      return true; // pas auto-généré V1
    case "voice_search":
      // Phrases conversationnelles courtes (heuristique : H1 en forme de question)
      return /\?/.test(input.bodyHtml.slice(0, 500));
    case "ai_overview":
      // ≥ 2 sources externes citées (optimisation AI Overview)
      return (input.citationCount ?? 0) >= 2;
    case "featured_snippet":
      // Doit avoir paragraphe data-aeo="tldr"
      return /data-aeo="tldr"/.test(input.bodyHtml);
    default:
      return true;
  }
}

/**
 * Construit le `auxBodyText` (contenu rendu HORS body : directAnswer, réponses
 * FAQ, keyTakeaway) à passer à `computeSeoScore` pour que `scoreWordCount`
 * reflète la longueur réellement indexée. Helper partagé par tous les générateurs.
 */
export function buildAuxBodyText(parts: {
  directAnswer?: string | null | undefined;
  faq?: ReadonlyArray<{ q?: string | null; a?: string | null }> | null | undefined;
  keyTakeaway?: string | null | undefined;
}): string {
  const segments: string[] = [];
  if (parts.directAnswer) segments.push(parts.directAnswer);
  if (parts.faq) {
    for (const item of parts.faq) {
      if (item?.q) segments.push(item.q);
      if (item?.a) segments.push(item.a);
    }
  }
  if (parts.keyTakeaway) segments.push(parts.keyTakeaway);
  return segments.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Mot-clé principal, version équipe éditoriale (12 pts) : titre 3, H1 3, méta-description 2,
 * premier paragraphe 2, au moins un H2 2.
 */
function scorePrimaryKeywordEquipe(input: SeoScoreInput): { got: number; reason?: string } {
  if (!input.primaryKeyword) return { got: 0, reason: "primaryKeyword absent" };
  const kw = normaliserTitre(input.primaryKeyword);
  const a = (t: string) => kw.length > 0 && ` ${normaliserTitre(t)} `.includes(` ${kw} `);
  const blocs = (b: "p" | "h2" | "h1") => extraireBlocs(input.bodyHtml, b);
  const inTitle = a(input.title);
  const inH1 = input.hasPageH1 ? inTitle : blocs("h1").some(a);
  const inMeta = a(input.metaDescription);
  const inPremier = a(blocs("p")[0] ?? "");
  const inH2 = blocs("h2").some(a);
  const got =
    (inTitle ? 3 : 0) + (inH1 ? 3 : 0) + (inMeta ? 2 : 0) + (inPremier ? 2 : 0) + (inH2 ? 2 : 0);
  return {
    got,
    reason: `KW '${kw}' title=${inTitle} h1=${inH1} meta=${inMeta} p1=${inPremier} h2=${inH2}`,
  };
}

function scorePassagesCitables(bodyHtml: string): { got: number; reason?: string } {
  const n = detecterPassagesCitables(bodyHtml).citables.length;
  if (n >= PASSAGES_CITABLES_MIN) return { got: 4 };
  if (n >= 2) return { got: 2, reason: `${n} passages citables (cible ${PASSAGES_CITABLES_MIN}+)` };
  return { got: 0, reason: `${n} passage(s) citable(s) (cible ${PASSAGES_CITABLES_MIN}+)` };
}

export function computeSeoScore(
  input: SeoScoreInput,
  env: EnvEquipeEditoriale = process.env,
): SeoScoreResult {
  if (equipeEditorialeActive(env)) return computeSeoScoreEquipe(input);
  const checks = [
    { criterion: "Title 50-60 chars", max: 10, ...scoreTitle(input.title) },
    { criterion: "Meta 140-160 chars", max: 10, ...scoreMetaDescription(input.metaDescription) },
    {
      criterion: "H1 unique",
      max: 8,
      ...scoreH1Unique(input.bodyHtml, input.hasPageH1, input.title),
    },
    { criterion: "3-8 H2", max: 10, ...scoreH2Structure(input.bodyHtml) },
    {
      criterion: "Primary KW title+H1+body",
      max: 12,
      ...scorePrimaryKeyword(
        input.bodyText,
        input.title,
        input.primaryKeyword,
        input.hasPageH1,
        input.motCleNaturel,
      ),
    },
    { criterion: "Direct answer 40-60 mots", max: 8, ...scoreDirectAnswer(input.directAnswer) },
    { criterion: "FAQ 4+", max: 8, ...scoreFaq(input.faqCount) },
    { criterion: "Internal links 3+", max: 6, ...scoreInternalLinks(input.internalLinkCount) },
    {
      criterion: "Word count",
      max: 10,
      ...scoreWordCount(input.bodyText, input.contentKind, input.auxBodyText),
    },
    { criterion: "Images alt + caption", max: 6, ...scoreImages(input) },
    {
      criterion: "Citations intent-aware",
      max: 6,
      ...scoreCitations(input.citationCount, input.searchIntent),
    },
    { criterion: "Canonical absolute", max: 3, ...scoreCanonical(input.canonical) },
    {
      criterion: "Person Manon JSON-LD",
      max: 3,
      ...scorePersonManon(input.hasPersonManonJsonLd),
    },
  ];

  const totalScore = checks.reduce((sum, c) => sum + c.got, 0);
  return {
    score: Math.min(100, totalScore),
    breakdown: checks,
    intentAligned: checkIntentAlignment(input),
  };
}

/**
 * Grille de l'équipe éditoriale (somme = 100). Différences avec la grille historique :
 *  - mot-clé : titre, H1, méta-description, premier paragraphe, un H2 (12 pts) ;
 *  - longueur 10 → 6 pts, et 4 pts pour « 3 passages citables » ;
 *  - auteur : l'auteur actuel (plume IA) compte, au même titre que la personne Manon.
 * La FAQ compte dès 4 questions, sans condition d'affichage enrichi (déjà le cas ici).
 */
function computeSeoScoreEquipe(input: SeoScoreInput): SeoScoreResult {
  const mots = scoreWordCount(input.bodyText, input.contentKind, input.auxBodyText);
  const checks = [
    { criterion: "Title 50-60 chars", max: 10, ...scoreTitle(input.title) },
    { criterion: "Meta 140-160 chars", max: 10, ...scoreMetaDescription(input.metaDescription) },
    {
      criterion: "H1 unique",
      max: 8,
      ...scoreH1Unique(input.bodyHtml, input.hasPageH1, input.title),
    },
    { criterion: "3-8 H2", max: 10, ...scoreH2Structure(input.bodyHtml) },
    { criterion: "Primary KW title+H1+meta+p1+H2", max: 12, ...scorePrimaryKeywordEquipe(input) },
    { criterion: "Direct answer 40-60 mots", max: 8, ...scoreDirectAnswer(input.directAnswer) },
    { criterion: "FAQ 4+", max: 8, ...scoreFaq(input.faqCount) },
    { criterion: "Internal links 3+", max: 6, ...scoreInternalLinks(input.internalLinkCount) },
    {
      criterion: "Word count",
      max: 6,
      got: Math.round(mots.got * 0.6),
      ...(mots.reason ? { reason: mots.reason } : {}),
    },
    { criterion: "Passages citables 3+", max: 4, ...scorePassagesCitables(input.bodyHtml) },
    { criterion: "Images alt + caption", max: 6, ...scoreImages(input) },
    {
      criterion: "Citations intent-aware",
      max: 6,
      ...scoreCitations(input.citationCount, input.searchIntent),
    },
    { criterion: "Canonical absolute", max: 3, ...scoreCanonical(input.canonical) },
    {
      criterion: "Auteur JSON-LD",
      max: 3,
      ...scorePersonManon(input.hasPersonManonJsonLd || input.hasAuteurActuelJsonLd),
    },
  ];
  const total = checks.reduce((sum, c) => sum + c.got, 0);
  return {
    score: Math.min(100, total),
    breakdown: checks,
    intentAligned: checkIntentAlignment(input),
  };
}
