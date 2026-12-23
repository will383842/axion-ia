/**
 * Content Generator — Pipeline partagé pour les 12 nouveaux content types
 * Sprint v7 Phase 8 (commit 2/4).
 *
 * Pattern strictement aligné sur `landing-ville-shared.ts` (Phase 5 commit 1)
 * mais factorisé pour 12 types métier différents :
 *
 *   1. long_tail_keyword       — Article long-tail SEO ciblé requête longue
 *   2. pain_point_solution     — Pain point métier → solution IA
 *   3. vs_comparator           — Comparatif vs concurrent direct
 *   4. alternative_to          — "Alternatives à X" pour SEO comparatif
 *   5. top_x_in_y              — Top 10 X dans Y (ville/secteur)
 *   6. how_to_x_in_y           — How-to localisé
 *   7. best_for_x_in_y         — Best practice ciblée audience
 *   8. calculator_roi          — Calculateur ROI IA (page interactive)
 *   9. glossary_term           — Définition glossaire pour topic IA
 *  10. what_is_x               — "Qu'est-ce que X" (intent informationnel)
 *  11. faq_geo                 — FAQ géolocalisée (paire ville × topic)
 *  12. case_study_local        — Démarche concrète par secteur
 *
 * Audit runtime 2026-05-24 — Productionisation V2 :
 *   + parseLlmJson helper centralisé (strip markdown fences)
 *   + KB retrieve top 8 chunks (RAG-enabled)
 *   + injectExternalLinks 4 sources d'autorité
 *   + Quality loop 3 iter + $0.15 budget cap + temperature progressive
 *   + maxTokens 8000 (au lieu de 3072)
 *   + Prompts renforcés : wordCount ≥ 1200, H2 ≥ 6, H3 ≥ 10, FAQ 6-8, links ≥ 4
 *   + Best-iteration tracking (en cas d'oscillation qualité)
 *
 * Note : les nouveaux ContentType enum values ne sont pas encore dans le client
 * Prisma TS local — on utilise des string casts via `as ContentType`.
 */

import { REGLE_TITRES_PROMPT, decrireDefautsTitres } from "../shared/titre-unique";
import { hashPrompt } from "../provenance/provenance-logger";
import { buildPh3PromptAugmentation } from "../prompt-augmentation";
import { consigneJourneeIA } from "../knowledge/journee-ia-fiche";
import { generate as routerGenerate } from "../providers/provider-router";
import { MAX_TOKENS_EXPANSION_CLAUDE, maxTokensChemin } from "../providers/blog-claude-budgets";
import { retrieve as kbRetrieve } from "../kb-client";
import { sanitizeContentGenHtml } from "../shared/html-sanitizer";
import { parseLlmJson } from "../shared/parse-llm-json";
import { generateAvecRelance } from "../shared/relance-sortie";
import { escapeLlmInput } from "../shared/prompt-input-escape";
import { getBrandVoiceForContentType } from "../brand/brand-voice";
import { consigneLisibiliteV2 } from "../brand/consigne-lisibilite";
import { avecConsigneConviction, guideConvictionActif } from "../brand/guide-conviction";
import { consigneAngle } from "../brand/positionnement";
import { avecConsigneContenuUtile, consigneContenuUtile } from "../brand/consigne-contenu-utile";
import { blocFichesGuide, blocGlossaireGuide } from "./branchement-guide";
import {
  REGLE_CHIFFRES_SOURCES,
  REGLE_DELAIS_GEO,
  REGLE_FAQ_GEO,
  REGLE_PARAGRAPHES_GEO,
  FAQ_MIN,
  FAQ_MAX,
  sectionChiffresVerifies,
} from "../kb/chiffres-verifies";
import { pickInternalExpert, buildExpertQuote } from "../brand/expert-bank";
import { computeReadabilityFr, readabilityFitScore } from "../quality/readability";
import { controlerLisibiliteV2, controlerParagraphesCourts } from "../quality/lisibilite-v2";
import { appendSourcesSection, articlePageSeoDefaults } from "../quality/article-quality";
import { analyserArticleCas, TYPE_CAS } from "../quality/controle-cas";
import { computeSeoScore, buildAuxBodyText } from "../quality/seo-score";
import { keywordPresentInText } from "@/server/content-gen/shared/keyword-match";
import { checkDoctrine } from "../quality/doctrine-check";
import { evaluateSoft404 } from "../quality/soft-404-gate";
import { injectExternalLinks } from "../links/external-links-injector";
import {
  runMultiJudge,
  scanWithOriginalityAi,
  passesOriginalityGate,
  type JudgeResult,
} from "../quality";
import type { ContentType } from "../../../../prisma/generated/client";
import { consigneDePasse, regleTitreActuel } from "./consigne-passe";
import type { GeneratorBaseInput, GeneratorOutput } from "./types";
import { getVilleCore } from "@/content/villes/core";
import { getVilleEconomicData } from "@/content/villes/economic-data";
import {
  buildLocalAnchorBlock,
  villeEconomicToAnchorFacts,
} from "@/server/content-gen/local/local-anchor";
import { inscrireCoutOriginality } from "@/server/content-gen/lib/couts-tiers";

const ORIGINALITY_SCAN_TIMEOUT_MS = 5_000;
const ORIGINALITY_MIN_BODY_CHARS = 100;

const QUALITY_THRESHOLD = 60;
const MAX_QUALITY_ITERATIONS = 3;
const BUDGET_CAP_USD = 0.15;
const MIN_WORD_COUNT = 1200;
/** « Démarche concrète » : le contrôle des cas exige 1 500 mots au moins. */
const MIN_WORD_COUNT_CAS = 1500;

export function minMotsPourType(contentTypeSlug: string): number {
  return contentTypeSlug === TYPE_CAS ? MIN_WORD_COUNT_CAS : MIN_WORD_COUNT;
}

/** Types de la base de connaissances injectés comme sources internes. Les cas (`case_study`) sont exclus pour la démarche concrète : aucun client à recopier. */
type TypesKb = NonNullable<Parameters<typeof kbRetrieve>[0]["filters"]>["types"];

export function typesSourcesInternes(contentTypeSlug: string): NonNullable<TypesKb> {
  return contentTypeSlug === TYPE_CAS
    ? ["methodology", "doctrine", "industry_use_case"]
    : ["methodology", "doctrine", "case_study", "industry_use_case"];
}

/**
 * Prompt système commun des générateurs v7-phase8 : doctrine + voix de marque + lisibilité V2
 * + `suffixe`, puis guide de conviction (idempotent ; éteint = sortie identique à l'existant).
 */
export function composerSystemPromptPhase8(
  systemPromptOverride: string,
  contentTypeSlug: string,
  suffixe: string,
  env: Record<string, string | undefined> = process.env,
): string {
  return avecConsigneConviction(
    `${systemPromptOverride}\n\n${getBrandVoiceForContentType(contentTypeSlug)}${consigneLisibiliteV2(contentTypeSlug, env)}${suffixe}`,
    env,
  );
}

/**
 * Jargon interne / promesse d'un outil inexistant (ex. « calculateur interactif
 * arrive Session 12+ ») : interdit sur une page publique.
 */
// Ciblé : « session 2 de formation » (texte légitime) n'est PAS touché ; seule la promesse l'est.
const PROMESSE_SRC =
  "(?:arrive|bient[ôo]t|prochainement|pr[ée]vu|disponible|sera)\\b[^.<>]{0,40}?Session\\s*\\d+|Session\\s*\\d+\\s*\\+|calculateur\\s+interactif\\s+arrive";
const PROMESSE_OUTIL_FUTUR_RE = new RegExp(PROMESSE_SRC, "i");

export function contientPromesseOutilFutur(texte: string): boolean {
  return PROMESSE_OUTIL_FUTUR_RE.test(texte);
}

/** Retire les phrases / paragraphes porteurs de la promesse (filet de sécurité). */
export function retirerPromesseOutilFutur(html: string): string {
  return html
    .replace(new RegExp(`<(p|li)[^>]*>[^<]*(?:${PROMESSE_SRC})[^<]*<\\/\\1>`, "gi"), "")
    .replace(new RegExp(`[^.<>]*(?:${PROMESSE_SRC})[^.<>]*\\.?`, "gi"), "");
}

export interface V7Phase8GeneratorConfig {
  /** Slug enum ContentType (string cast côté local en attendant regen client). */
  readonly contentTypeSlug: string;
  readonly humanLabel: string;
  /** System prompt complet (doctrine + spécificité type). */
  readonly systemPromptOverride: string;
  /** Section additionnelle injectée dans user prompt (focus produit/CTA). */
  readonly userPromptFocusSection: string;
  /** CTA href recommandé. */
  readonly recommendedCtaHref: string;
  readonly recommendedCtaLabel: string;
  /**
   * Consigne « contenu utile » : « corps » (questions de dirigeants, tableau, calcul en heures,
   * prix par le jeton) pour un long article ; « questions » pour un format court ; absent = aucune
   * (types exclus avec leur raison dans `consigne-contenu-utile-registre.spec.ts`).
   */
  readonly consigneContenuUtile?: "corps" | "questions";
  /** F147 : portée appliquée seulement guide allumé (types sans consigne historique). */
  readonly consigneContenuUtileGuide?: "corps" | "questions";
}

interface ParsedOutput {
  title: string;
  metaTitle: string;
  metaDescription: string;
  slug: string;
  directAnswer: string;
  bodyHtml: string;
  faq: ReadonlyArray<{ q: string; a: string }>;
  tags: ReadonlyArray<string>;
  keyTakeaway?: string;
  expertTake?: string;
}

/**
 * Pipeline V7 Phase 8 — Quality loop intégrée (audit 2026-05-24 V2).
 */
export async function runV7Phase8Pipeline(
  input: GeneratorBaseInput,
  config: V7Phase8GeneratorConfig,
): Promise<GeneratorOutput> {
  const safeIntent = escapeLlmInput(input.targetSearchIntent, { maxLen: 30 });
  const safeKeyword = escapeLlmInput(input.primaryKeyword ?? "IA opérationnelle", { maxLen: 100 });
  const safeVilleSlug = input.anchorVilleSlug
    ? escapeLlmInput(input.anchorVilleSlug, { maxLen: 60 })
    : "";

  // Ancrage local ACTIVÉ (2026-07-04) — injecte les VRAIES données économiques
  // de la ville (pôles de compétitivité, secteurs dominants, INSEE, tissu local)
  // dans le prompt, pour que chaque ville produise un contenu RÉELLEMENT
  // différent (Grenoble = recherche/microélectronique ≠ Saint-Étienne =
  // design/industrie). Corrige le templating cause n°1 des doublons sémantiques
  // (« formation IA <ville> » quasi-identiques). Données SSOT réelles, jamais
  // inventées ; sans données éco (villes hors des 40 sourcées) → ancrage minimal
  // (nommer la ville + interdiction de génériques/invention). Fail-soft total.
  let localAnchorBlock = "";
  if (input.anchorVilleSlug) {
    const villeMeta = getVilleCore(input.anchorVilleSlug);
    if (villeMeta) {
      const kbFacts = villeEconomicToAnchorFacts(getVilleEconomicData(input.anchorVilleSlug), {
        ville: villeMeta.nameFr,
        departement: villeMeta.departementLabel ?? villeMeta.departement ?? "",
        region: villeMeta.region,
      });
      localAnchorBlock = buildLocalAnchorBlock({
        ville: villeMeta.nameFr,
        departement: villeMeta.departementLabel ?? villeMeta.departement ?? "",
        region: villeMeta.region,
        kbFacts,
      });
    }
  }

  // Refonte templates 2026-06-22 — expert interne choisi DÉTERMINISTIQUEMENT
  // (nom/titre fixés depuis la banque ; le LLM ne rédige que le texte). Le sujet
  // dérive du primaryKeyword (sinon du label humain du type Phase-8).
  const expert = pickInternalExpert({
    contentType: input.contentType,
    templateVariant: input.templateVariant,
    audienceSize: input.targetAudienceSize,
    topic: input.primaryKeyword ?? config.humanLabel,
  });

  // 1. KB retrieve top 8 chunks (audit 2026-05-24 — Phase 8 v7 maintenant RAG-enabled)
  // P0-6 audit KB 2026-05-29 — bride anti-collapse : on ne grounde QUE sur du
  // savoir curé (méthodo/doctrine/cas concrets + les 340 faits services seedés
  // en `industry_use_case`), JAMAIS sur le contenu auto-généré long-tail des 12
  // générateurs Phase-8 eux-mêmes (sinon boucle auto-alimentée → collapse à
  // grande échelle). Set identique à ville-hub-copy (seul generator déjà bridé).
  const kbChunks = await kbRetrieve({
    query: `${safeKeyword} ${config.contentTypeSlug} ${safeVilleSlug}`,
    locale: "fr",
    k: 8,
    filters: {
      audiences: ["public"],
      types: typesSourcesInternes(config.contentTypeSlug),
    },
    mode: "hybrid",
  });
  const kbContext = kbChunks.map((c) => `[${c.type}] ${c.title}\n${c.excerpt ?? ""}`).join("\n\n");

  // 2. External links 4 sources d'autorité (audit 2026-05-24)
  const externalLinksCtx = injectExternalLinks(input, { count: 4, minAuthority: 4 });

  // PH3b — augmentation pain-matrix + ancrage local APPENDUE APRÈS la brand-voice
  // (jamais en remplacement). No-op (chaîne vide) si flag QUALITY_PROFILES_ENABLED OFF.
  const systemPromptBase = composerSystemPromptPhase8(
    config.systemPromptOverride,
    config.contentTypeSlug,
    `${buildPh3PromptAugmentation(input, { inclureGuide: false })}${consigneJourneeIA(input.primaryKeyword, ...(input.secondaryKeywords ?? []), input.rssItemTitle, input.rssItemSummary)}`,
  );
  // F147 — les types sans consigne « contenu utile » historique la reçoivent seulement si le guide
  // est allumé (`consigneContenuUtileGuide`) ; éteint, prompt identique à l'existant.
  const porteeContenuUtile =
    config.consigneContenuUtile ??
    (guideConvictionActif() ? config.consigneContenuUtileGuide : undefined);
  const systemPromptWithBrandVoice = porteeContenuUtile
    ? avecConsigneContenuUtile(systemPromptBase, porteeContenuUtile)
    : systemPromptBase;
  const blocContenuUtile = porteeContenuUtile
    ? `${consigneContenuUtile(porteeContenuUtile)}\n\n`
    : "";
  // F147 — fiches public/secteur et glossaire dans le MESSAGE UTILISATEUR, guide allumé seulement.
  const blocsGuideUtilisateur = `${blocGlossaireGuide([input.primaryKeyword, ...(input.secondaryKeywords ?? [])])}${blocFichesGuide(input)}`;

  let bestParsed: ParsedOutput | null = null;
  let bestScore = -1;
  let bestExtras: {
    wordCount: number;
    readabilityScore: number;
    seoScore: number;
    doctrinePassed: boolean;
  } | null = null;
  let accumulatedCostUsd = 0;
  // Lot CG-L23 : dernière sortie restée coupée après relances → relecture humaine.
  let sortieTronquee = false;
  let bestTronque = false;
  let lastTokensInput = 0;
  let lastTokensOutput = 0;
  let lastCitations: ReadonlyArray<{ url: string; title: string; publishedAt?: string }> = [];
  let lastPromptHash = "";
  let prevFeedback = "";
  let iteration = 0;

  while (iteration < MAX_QUALITY_ITERATIONS) {
    const retourDePasse = consigneDePasse(input.improvementFeedback, prevFeedback);
    const feedbackSection = retourDePasse
      ? `\n\n## Retour qualité passe précédente — corrige impérativement\n${retourDePasse}${regleTitreActuel(input)}`
      : "";

    const userPrompt = `Génère un contenu Axion-IA de type "${config.contentTypeSlug}" (${config.humanLabel}).
Primary keyword : ${safeKeyword}.
Intent : ${safeIntent}.
${localAnchorBlock ? `\n${localAnchorBlock}\n` : safeVilleSlug ? `Ville cible : ${safeVilleSlug}.\n` : ""}
${config.userPromptFocusSection}

## CONTRAINTES STRICTES (re-gen si non-respect)
- Body HTML : ${minMotsPourType(config.contentTypeSlug)}-2000 mots minimum (anti-doorway HCU 2024)
- Structure : ≥ 6 balises <h2> + ≥ 10 balises <h3>
- Sous CHAQUE <h2>, commence la section par une réponse autonome de 40 à 60 mots, en une phrase complète qui répond directement au titre de la section et reste citable hors contexte. Enveloppe-la dans <p data-aeo="answer">…</p>. Le reste du développement suit ensuite.
- ${REGLE_CHIFFRES_SOURCES}
- À la première occurrence d'un terme technique, encadre-le avec <dfn> ou <span class="glossary-term" title="définition courte">terme</span>.
- Quand c'est pertinent (1 à 2 max), utilise un encadré : <aside class="callout callout-warning"><p class="callout-label">Attention</p><p>…</p></aside>. Variantes de classe : callout-info, callout-note, callout-warning, callout-danger.
- Intertitres : chaque <h2> est une question complète telle qu'un dirigeant la tape, terminée par ? (au moins 60 % des <h2> ; sections fixes permises : « Questions fréquentes », « Ce que ça change… »)
- Paragraphes : ${REGLE_PARAGRAPHES_GEO}
- Plan : la réponse d'abord, puis critères, étapes, erreurs, coûts et délais sourcés ; UNE seule section « comment Axion-IA.com s'y prend » à la fin
- ${REGLE_DELAIS_GEO}
- ${REGLE_FAQ_GEO}
- ≥ 4 liens externes <a> vers sources d'autorité (INSEE, DARES, BPI, EU AI Act…)
- ≥ 3 liens internes vers /audit, /formations, /implementation, /un-a-un
- Le primary keyword DOIT apparaître textuellement dans le <h1> ET début du metaTitle.
${REGLE_TITRES_PROMPT}
- metaDescription : OBLIGATOIREMENT 140 à 160 caractères (compte les espaces), phrase complète. NE JAMAIS descendre sous 140 : développe jusqu'à la fourchette. NE PAS dépasser 160.
- INTERDIT (marketing-hype, doctrine §21 — chaque mot fait baisser la note qualité ; « garanti » et « sans risque » promettant un résultat bloquent la publication) : « unique », « meilleur », « la meilleure », « leader », « n°1 », « révolutionnaire », « exceptionnel », « incroyable », « incontournable », « garanti », « sans risque », « instantané ». Écris factuel et sobre.
- FINANCEMENT : ne mentionne AUCUN financement ni aide publique (ni CPF, Mon Compte Formation, RNCP, OPCO, France Travail, ni financement « à 100 % », « intégral » ou « gratuit »). Axion-IA n'a pas cette habilitation : mention illégale.
- Ne JAMAIS présenter Axion-IA comme partenaire/membre/labellisé d'une institution nommée (CCI, pôle, université, France Compétences…) ni citer un client nommé : ces entités sont du contexte, pas des relations d'Axion-IA.

## Sources internes Axion-IA (à citer en priorité)
${kbContext}
${externalLinksCtx.markdownSection}${feedbackSection}

## CTA recommandé
href : ${config.recommendedCtaHref}
label : ${config.recommendedCtaLabel}

## Avis d'expert
"expertTake" = une prise de position de ${expert.name} (${expert.title}) : perspective d'expert concise et utile sur le sujet, sans chiffre inventé.

## Champs synthèse (AEO)
- "directAnswer": OBLIGATOIRE — réponse directe et autonome de 40 à 60 mots à la question / au sujet principal ("${safeKeyword}"), en phrases complètes, citable telle quelle par une IA. Jamais vide, jamais sous 40 mots.
- "keyTakeaway": 1 à 2 phrases = LE point clé à retenir (synthèse autonome, citable telle quelle par une IA).
- "expertTake": 1 à 2 phrases = prise de position d'expert (perspective/insight concret), SANS statistique inventée, signée par l'expert nommé ci-dessus.

${consigneAngle(input.jobId)}${blocsGuideUtilisateur}
${sectionChiffresVerifies()}${blocContenuUtile}## Output attendu (JSON strict, sans balise markdown)
{ title, metaTitle, metaDescription, slug, directAnswer, bodyHtml, faq:[{q,a}×5 à 8], tags:[string×4-8], keyTakeaway, expertTake }`;

    lastPromptHash = hashPrompt(systemPromptWithBrandVoice + userPrompt);

    const llmResult = await generateAvecRelance(
      routerGenerate,
      {
        jobId: input.jobId,
        contentType: config.contentTypeSlug as ContentType,
        role: "text",
        blogClaudeRole: "ecriture",
        systemPrompt: systemPromptWithBrandVoice,
        userPrompt,
        maxTokens: maxTokensChemin(config.contentTypeSlug, 8000, MAX_TOKENS_EXPANSION_CLAUDE),
        temperature: iteration === 0 ? 0.7 : iteration === 1 ? 0.5 : 0.3,
      },
      { controleMeta: true, coutDejaEngageUsd: accumulatedCostUsd },
    );

    accumulatedCostUsd += llmResult.costUsd;

    sortieTronquee = llmResult.tronque === true;
    lastTokensInput = llmResult.tokensInput;
    lastTokensOutput = llmResult.tokensOutput;
    lastCitations = llmResult.citations ?? [];
    iteration++;

    let parsed: ParsedOutput;
    try {
      parsed = parseLlmJson<ParsedOutput>(llmResult.output);
    } catch {
      prevFeedback =
        "La réponse précédente n'était pas du JSON valide. Retourne UNIQUEMENT un objet JSON, sans balise markdown.";
      if (accumulatedCostUsd >= BUDGET_CAP_USD) break;
      continue;
    }

    // Robustesse (2026-07-02) : le LLM peut renvoyer un JSON VALIDE mais avec des
    // champs manquants (observé sur faq_geo → bodyHtml/faq absents). On coerce vers
    // des valeurs sûres AVANT tout .length / sanitize, sinon crash « Cannot read
    // properties of undefined (reading 'length') ». Un champ manquant fait alors
    // simplement échouer un gate (re-génération propre) au lieu de tuer le job.
    parsed.bodyHtml = typeof parsed.bodyHtml === "string" ? parsed.bodyHtml : "";
    parsed.faq = Array.isArray(parsed.faq) ? parsed.faq : [];
    parsed.tags = Array.isArray(parsed.tags) ? parsed.tags : [];

    // Garde : jamais de jargon interne ni de promesse d'outil inexistant en public.
    const gardePromesse = config.contentTypeSlug === "calculator_roi";
    if (gardePromesse && contientPromesseOutilFutur(parsed.bodyHtml)) {
      parsed.bodyHtml = retirerPromesseOutilFutur(parsed.bodyHtml);
    }
    parsed.faq = parsed.faq.filter(
      (f) => !gardePromesse || !contientPromesseOutilFutur(`${f?.q ?? ""} ${f?.a ?? ""}`),
    );

    // keyword-in-H1 (parité blog_from_keywords, 2026-06-22) : le H1 rendu = `parsed.title`.
    // Matching robuste par tokens (IA⇄intelligence artificielle). Depuis la règle de titre unique,
    // un défaut ne lève plus jamais « aucun output valide » : il est rendu au modèle à la passe
    // suivante (s'il en reste une) et la meilleure sortie part telle quelle ; B11 la retient.
    const defautsMotCle: string[] = [];
    if (input.primaryKeyword) {
      if (!keywordPresentInText(input.primaryKeyword, parsed.title ?? "")) {
        defautsMotCle.push(
          `le titre "${parsed.title ?? "(absent)"}" (= H1 de la page) doit couvrir le mot-clé "${input.primaryKeyword}" (chaque mot significatif ; « IA » accepté pour « intelligence artificielle »)`,
        );
      }
      const mt = (parsed.metaTitle ?? "").trim();
      if (mt.length < 15 || !keywordPresentInText(input.primaryKeyword, mt)) {
        defautsMotCle.push(
          `le metaTitle "${mt || "(vide)"}" doit couvrir le mot-clé "${input.primaryKeyword}" (38-45 caractères, sans « Axion-IA », mot-clé dans les 3 premiers mots)`,
        );
      }
    }

    // Règle de titre unique : H1 45-70 et metaTitle 38-45, jamais coupés. Un défaut ne rend jamais
    // la sortie impossible : il est rendu au modèle à la passe suivante (s'il en reste une), et la
    // meilleure sortie part telle quelle ; la porte qualité (B11) la retient avec un motif lisible.
    const defautsTitres = [
      ...defautsMotCle,
      ...decrireDefautsTitres(parsed, { motCle: input.primaryKeyword }),
    ];

    parsed.bodyHtml = sanitizeContentGenHtml(parsed.bodyHtml);
    // Round 4 — section Sources d'autorité déterministe (citations garanties).
    parsed.bodyHtml = appendSourcesSection(parsed.bodyHtml, externalLinksCtx.links);
    const bodyText = parsed.bodyHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
    const internalLinkCount = (parsed.bodyHtml.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length;
    const citationCount = (parsed.bodyHtml.match(/<a\b[^>]*href="https?:\/\//gi) ?? []).length;
    const readability = computeReadabilityFr(bodyText);
    const doctrine = await checkDoctrine(bodyText);
    const seo = computeSeoScore({
      title: parsed.title,
      metaDescription: parsed.metaDescription,
      bodyHtml: parsed.bodyHtml,
      bodyText,
      auxBodyText: buildAuxBodyText({
        directAnswer: parsed.directAnswer,
        faq: parsed.faq,
        keyTakeaway: parsed.keyTakeaway,
      }),
      directAnswer: parsed.directAnswer,
      faqCount: parsed.faq.length,
      internalLinkCount,
      citationCount,
      ...(input.primaryKeyword ? { primaryKeyword: input.primaryKeyword } : {}),
      searchIntent: input.targetSearchIntent,
      // CORRECTIF SCORING 2026-06-17 : le contentKind était codé "article" pour
      // les 12 types Phase-8 → faq_geo (court par design) était noté avec la
      // cible long-form (800 mots) et perdait 10 pts word-count. On dérive le
      // vrai kind du type pour appliquer les bons seuils.
      // Page-level MESURÉ (canonical validée, 0 image avant le publish) : cf. articlePageSeoDefaults.
      ...articlePageSeoDefaults(parsed.slug ?? "", config.contentTypeSlug),
    });

    // RECALIBRATION QUALITÉ (round 2) — qualityScore = moyenne(SEO, lisibilité
    // FITNESS). La lisibilité Flesch brute pénalisait le contenu IA B2B (dense
    // par nature) ; readabilityFitScore crédite pleinement une densité
    // professionnelle (cf. readability.ts). Anti-dilution.
    const readabilityFit = readabilityFitScore(readability.score);
    const score = doctrine.passed
      ? Math.round((seo.score + readabilityFit) / 2)
      : Math.max(0, Math.round((seo.score + readabilityFit) / 2) - 30);

    if (score > bestScore) {
      bestScore = score;
      bestParsed = parsed;
      bestTronque = sortieTronquee;
      bestExtras = {
        wordCount,
        readabilityScore: readability.score,
        seoScore: seo.score,
        doctrinePassed: doctrine.passed,
      };
    }

    // Démarche concrète : les problèmes du contrôle des cas (témoignage, chiffre sans source, sources) sont rendus au modèle.
    const problemesCas = analyserArticleCas(parsed.bodyHtml, config.contentTypeSlug).problemes;
    const minMots = minMotsPourType(config.contentTypeSlug);
    if (
      score >= QUALITY_THRESHOLD &&
      wordCount >= minMots &&
      problemesCas.length === 0 &&
      defautsTitres.length === 0
    )
      break;
    if (accumulatedCostUsd >= BUDGET_CAP_USD) break;

    const issues: string[] = [];
    if (wordCount < minMots)
      issues.push(`wordCount=${wordCount} < ${minMots} requis — étoffer chaque section`);
    if (seo.score < 60) issues.push("densité keyword faible OU balises H2/H3 insuffisantes");
    if (readability.score < 60) issues.push("phrases trop longues — viser 15-20 mots/phrase max");
    // Lisibilité V2 (CONTENU_LISIBILITE_V2) : liste vide si l'interrupteur est éteint.
    for (const p of controlerLisibiliteV2(parsed.bodyHtml, process.env, config.contentTypeSlug)) {
      issues.push(p.message);
    }
    // Paragraphes courts (GEO-B) : signal au-delà de 90 mots, sans dépendre de l'interrupteur.
    for (const p of controlerParagraphesCourts(parsed.bodyHtml)) issues.push(p.message);
    if (!doctrine.passed)
      issues.push(
        `violations doctrine : ${doctrine.blockingViolations.map((v) => v.pattern).join(", ")}`,
      );
    if (parsed.faq.length < FAQ_MIN || parsed.faq.length > FAQ_MAX)
      issues.push(`FAQ ${parsed.faq.length} hors de ${FAQ_MIN} à ${FAQ_MAX} questions`);
    if (citationCount < 4)
      issues.push(`citations externes ${citationCount} < 4 — ajouter sources d'autorité`);
    if (internalLinkCount < 3)
      issues.push(
        `internal_links ${internalLinkCount} < 3 — lier /audit, /formations, /implementation`,
      );
    issues.push(...problemesCas);
    if (defautsTitres.length > 0)
      issues.push(
        `titres à corriger, sans rien couper (phrases entières) : ${defautsTitres.join(" ; ")}`,
      );
    prevFeedback = `Score ${score}/100 insuffisant. À corriger : ${issues.join(" ; ")}.`;
  }

  if (!bestParsed || !bestExtras) {
    throw new Error(
      `${config.contentTypeSlug} aucun output valide après ${iteration} itérations (cost=$${accumulatedCostUsd.toFixed(4)})`,
    );
  }
  const parsed = bestParsed;
  const finalBodyText = parsed.bodyHtml
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const finalReadingTimeMinutes = Math.max(1, Math.round(bestExtras.wordCount / 200));

  // Multi-judge ensemble
  const internalJudge: JudgeResult = {
    judgeName: "internal-heuristic",
    score: bestScore,
    feedback: `seo:${bestExtras.seoScore} readability:${bestExtras.readabilityScore} doctrine:${bestExtras.doctrinePassed ? "ok" : "fail"} iter:${iteration}`,
    costUsd: 0,
    tokens: 0,
  };
  const multiJudge = await runMultiJudge(
    {
      jobId: `phase8-${config.contentTypeSlug}`,
      title: parsed.title,
      metaTitle: parsed.metaTitle,
      metaDescription: parsed.metaDescription,
      bodyHtml: parsed.bodyHtml,
      bodyText: finalBodyText,
      faq: parsed.faq.map((q) => ({ question: q.q, answer: q.a })),
      contentType: config.contentTypeSlug,
    },
    internalJudge,
  );
  const qualityScore = multiJudge.consensusScore;
  if (multiJudge.tieBreakerUsed) {
    console.log(
      `[v7-phase8-pipeline] multi-judge arbitered ${config.contentTypeSlug} consensus=${qualityScore} variance=${multiJudge.variance}`,
    );
  }

  // Originality.ai gate
  let originalityPassed = true;
  let originalityCostUsd = 0;
  let originalityReason: string | null = null;
  if (finalBodyText.length >= ORIGINALITY_MIN_BODY_CHARS) {
    try {
      const scan = await Promise.race([
        scanWithOriginalityAi({
          contentText: finalBodyText,
          contentType: config.contentTypeSlug,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("originality_timeout")), ORIGINALITY_SCAN_TIMEOUT_MS),
        ),
      ]);
      originalityCostUsd = scan.costUsd;
      // Constat 5 — scan Originality.ai payant : inscrit au registre (fail-soft).
      await inscrireCoutOriginality({ costUsd: scan.costUsd, fallback: scan.fallback });
      const gate = passesOriginalityGate(scan);
      originalityPassed = gate.passed;
      originalityReason = gate.reason;
      if (!originalityPassed) {
        console.log(
          `[v7-phase8-pipeline] originality gate FAIL ${config.contentTypeSlug} reason=${originalityReason}`,
        );
      }
    } catch (err) {
      console.log(
        `[v7-phase8-pipeline] originality scan error ${config.contentTypeSlug} err=${String(err)}`,
      );
    }
  }

  const soft404 = evaluateSoft404({
    wordCount: bestExtras.wordCount,
    hasFullLocalBusinessJsonLd: false,
    hasLocalCase: false,
    faqCount: parsed.faq.length,
  });

  const indexationTier: GeneratorOutput["indexationTier"] =
    soft404.isSoft404 || qualityScore < QUALITY_THRESHOLD || !originalityPassed
      ? "tier_3_noindex_nofollow"
      : bestExtras.doctrinePassed && qualityScore >= 70
        ? "tier_2_noindex_follow"
        : "tier_3_noindex_nofollow";

  const expertQuote = buildExpertQuote(expert, parsed.expertTake);

  return {
    title: parsed.title,
    metaTitle: parsed.metaTitle,
    metaDescription: parsed.metaDescription,
    slug: parsed.slug,
    directAnswer: parsed.directAnswer,
    bodyHtml: parsed.bodyHtml,
    bodyText: finalBodyText,
    faq: parsed.faq.map((q) => ({ question: q.q, answer: q.a })),
    tags: parsed.tags,
    // Refonte templates 2026-06-22 — point clé + avis d'expert interne. Le
    // nom/titre sont fixés par la banque (jamais le LLM) ; buildExpertQuote
    // renvoie undefined si le texte est vide → bloc non rendu.
    ...(parsed.keyTakeaway?.trim() ? { keyTakeaway: parsed.keyTakeaway.trim() } : {}),
    ...(expertQuote ? { expertQuote } : {}),
    indexationTier,
    qualityScore,
    seoScore: bestExtras.seoScore,
    readabilityScore: bestExtras.readabilityScore,
    wordCount: bestExtras.wordCount,
    readingTimeMinutes: finalReadingTimeMinutes,
    totalTokens: lastTokensInput + lastTokensOutput,
    ...(bestTronque ? { sortieTronquee: true } : {}),
    totalCostUsd: accumulatedCostUsd + originalityCostUsd,
    citations: lastCitations,
    // External Links DB — IDs des liens d'autorité injectés (propagés au worker
    // pour tracking rotation + persistance des citations structurées). Les 12 types
    // Phase 8 les omettaient : le tracking ne reposait que sur la détection body.
    selectedExternalLinkIds: externalLinksCtx.ids,
    promptHash: lastPromptHash,
    // H2 — traçabilité KB : quels faits ont nourri ce contenu Phase 8.
    kbEntryIds: kbChunks.map((c) => c.entryId),
  };
}
