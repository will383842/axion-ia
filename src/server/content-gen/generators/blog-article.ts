/**
 * Generator — article de blog générique depuis un contexte de campagne.
 *
 * Différences vs blog-from-keywords :
 * - primaryKeyword optionnel (synthétisé depuis anchorVilleSlug + templateVariant)
 * - Angle "mise en pratique / retour terrain" plutôt que ciblage keyword pur
 * - Audience B2B : TPE et PME de tous les métiers, associations, fédérations, collectivités
 *   et administrations ; un public précis par article — format conseil opérationnel
 *
 * ARCHITECTURE 3-APPELS (2026-06-25) — voir audit content-gen profond.
 * Le mono-appel JSON faisait écrire le modèle court (~400 mots, finish_reason
 * stop) car il devait produire title+meta+FAQ+body en un seul objet. On scinde :
 *   1) PLAN (1 appel, UNE fois) : title/meta/directAnswer/FAQ/keyTakeaway +
 *      outline de 8 sections H2 (titre + brief).
 *   2) EXPANSION (boucle qualité max 2 itérations) : développe l'outline en
 *      bodyHtml complet par tranches de 4 sections (130-190 mots/section).
 */

import {
  REGLE_TITRES_PROMPT,
  consigneCorrectionTitres,
  decrireDefautsTitres,
} from "../shared/titre-unique";
import { taillePourPrompt } from "@/server/content-gen/brand/positionnement";
import { generate as routerGenerate } from "../providers/provider-router";
import { coutErreurTronquee, estSortieJsonTronquee } from "../providers/IProvider";
import { UnrecoverableError } from "bullmq";
import { interrupteurBlogClaude } from "../providers/blog-claude";
import { hashPrompt } from "../provenance/provenance-logger";
import { retrieve as kbRetrieve } from "../kb-client";
import { computeReadabilityFr } from "../quality/readability";
import { computeSeoScore, buildAuxBodyText } from "../quality/seo-score";
import {
  articlePageSeoDefaults,
  qualityFromScores,
  appendSourcesSection,
} from "../quality/article-quality";
import { checkDoctrine } from "../quality/doctrine-check";
import { evaluateSoft404 } from "../quality/soft-404-gate";
import { sanitizeContentGenHtmlSansH1 } from "../shared/html-sanitizer";
import { parseLlmJson } from "../shared/parse-llm-json";
import {
  generateAvecRelance,
  jetonsDuSecondEssai,
  plafondRelanceEcriture,
} from "../shared/relance-sortie";
import {
  MAX_TOKENS_EXPANSION_CLAUDE,
  MAX_TOKENS_PLAN_CLAUDE,
  maxTokensChemin,
} from "../providers/blog-claude-budgets";
import { expandOutlineChunked } from "../shared/expand-outline-chunked";
import { escapeLlmInput } from "../shared/prompt-input-escape";
import { logStep } from "../shared/generation-log";
import { consigneDePasse, sectionConsignePlan } from "./consigne-passe";
import type { Generator, GeneratorBaseInput, GeneratorOutput } from "./types";
import { injectBrandVoice } from "../brand/brand-voice";
import { consigneAngle } from "../brand/positionnement";
import {
  avecConsigneContenuUtile,
  consigneContenuUtile,
  EXCEPTION_EXEMPLE_HEURES,
} from "../brand/consigne-contenu-utile";
import {
  GEO_CHIFFRES,
  GEO_DEFINITIONS,
  GEO_DELAIS,
  GEO_FAQ,
  GEO_H2,
  GEO_PARAGRAPHES,
  GEO_PLAN,
  borneFaqGeo,
  defautsFaqGeo,
} from "../brand/consigne-geo-article";
import { sectionChiffresVerifies } from "../kb/chiffres-verifies";
import { pickInternalExpert, buildExpertQuote } from "../brand/expert-bank";
import { getGlossaryContext } from "../brand/glossary-context";
import { injectInternalLinks } from "../links/internal-link-catalog";
import { injectExternalLinks } from "../links/external-links-injector";
import { getIntentPromptAddendum } from "../shared/intent-prompt-adapter";
import { buildPh3PromptAugmentation } from "../prompt-augmentation";
import { blocFichesGuide } from "./branchement-guide";
import { consigneJourneeIA } from "../knowledge/journee-ia-fiche";
import { applySystemPromptOverride } from "@/server/content-gen/template-resolver";
import { getFinancingPromptFact } from "@/server/qualiopi/config/financing";
import { extractMentionedCitiesFromText } from "@/lib/geo/extract-mentioned-cities";
import { keywordPresentInText } from "@/server/content-gen/shared/keyword-match";

// ARCHITECTURE 3-APPELS (2026-06-25)
const QUALITY_THRESHOLD = 75;
const MAX_QUALITY_ITERATIONS = 2;
const BUDGET_CAP_USD = 0.3;
// Plancher de longueur DUR : avec l'archi 3-appels la cible réaliste est 850+
// mots de corps (≈ 1100-1400 mots rendus avec FAQ/directAnswer). La boucle ne
// sort pas tant que le corps n'atteint pas ce seuil.
const MIN_WORD_COUNT = 850;

// ───────────────────────────────────────────────────────────────────────────
// ARCHITECTURE 3-APPELS (2026-06-25)
// ───────────────────────────────────────────────────────────────────────────

// APPEL 1 — PLAN : produit l'ossature (métadonnées + FAQ + outline 8 sections).
// PAS de bodyHtml ici (c'est l'appel 2 qui développe).
const SYSTEM_PROMPT_PLAN = injectBrandVoice(
  `Tu rédiges pour Axion-IA.com (article signé Williams Jullin ; aucun prénom de persona dans le texte), qui transforme les petites et moyennes entreprises françaises ; l'IA est le moyen.
Tu prépares le PLAN d'un article de blog FR optimisé SEO/AEO 2026 (le corps sera rédigé séparément). Règles :
- Ancré sur les « Sources internes Axion-IA » fournies (faits KB). Rien d'inventé : ni cas client fictif, ni chiffre non sourcé. ${EXCEPTION_EXEMPLE_HEURES}
- INTERDIT : article purement définitionnel. L'angle est TOUJOURS la question du lecteur et une tâche précise de son métier (exemples concrets signalés comme illustratifs).
- 0 prix en dur, ${GEO_DELAIS}, 0 numéro de téléphone (uniquement contact@axion-ia.com). ${EXCEPTION_EXEMPLE_HEURES}
${REGLE_TITRES_PROMPT}
- Titre : pas de liste de mots-clés collés ; pas d'étiquette « TPE/PME » (écris « petites et moyennes entreprises » ou le métier visé) ; pas de « comparatif » ni de « meilleurs » sauf si l'article contient un tableau d'au moins 3 lignes.
- "metaDescription" : OBLIGATOIREMENT 140 à 160 caractères (compte les espaces), phrase complète avec bénéfice clair + keyword naturel. NE JAMAIS descendre sous 140 caractères : développe jusqu'à atteindre la fourchette. NE PAS dépasser 160.
- "directAnswer" : OBLIGATOIREMENT **40 à 60 mots** (ni moins, ni plus), réponse autonome et complète au sujet, citable seule par une IA (AI Overview / vocal). NE JAMAIS répondre en moins de 40 mots : ajoute le « comment » / « pourquoi » concret jusqu'au plancher.
- ${GEO_FAQ}
- "keyTakeaway" : 1-2 phrases = LE point clé à retenir (synthèse autonome citable).
- "expertTake" : 1-2 phrases = prise de position d'expert, sans statistique inventée.
- "outline" : **8 sections <h2>** ${GEO_PLAN} Chaque entrée = { h2 (${GEO_H2}), brief (1 phrase : ce que la section doit développer, ancré sur un fait KB précis) }. PAS de section définitionnelle creuse.
- INTERDIT (marketing-hype, doctrine § 21 — chaque mot fait baisser la note qualité ; « garanti » et « sans risque » promettant un résultat bloquent la publication) : « unique », « meilleur », « la meilleure », « leader », « n°1 », « révolutionnaire », « exceptionnel », « incroyable », « incontournable », « garanti », « sans risque », « instantané ». Reste factuel et sobre.
- Output JSON strict : { title, metaTitle, metaDescription, slug, directAnswer, faq:[{q,a}×5 à 8], tags, keyTakeaway, expertTake, outline:[{h2,brief}×8] }`,
  "blog_article",
);

// APPEL 2 — EXPANSION : développe l'outline en bodyHtml complet et long.
// C'est ici que se joue la LONGUEUR : chaque section doit faire 130-190 mots.
const SYSTEM_PROMPT_EXPAND = injectBrandVoice(
  `Tu rédiges pour Axion-IA.com (article signé Williams Jullin ; aucun prénom de persona dans le texte). Tu RÉDIGES le corps HTML d'un article de blog FR à partir d'un plan déjà validé. Règles absolues :
- GROUNDING OBLIGATOIRE : développe CHAQUE section à partir des « Sources internes Axion-IA » fournies (méthodologie, étapes, livrables, ROI RÉELS). Si un fait précis manque, reste général et factuel SANS rien inventer (ni cas client fictif, ni chiffre non sourcé). ${EXCEPTION_EXEMPLE_HEURES}
- INTERDIT : fabriquer un cas client (« Entreprise Anonyme », « une PME de la région »…) — n'utilise QUE les cas réels présents dans les faits fournis ; à défaut, n'invente aucun exemple chiffré. ${EXCEPTION_EXEMPLE_HEURES}
- INTERDIT : section purement définitionnelle. L'angle est TOUJOURS la question du lecteur et une tâche précise de son métier (exemples concrets signalés comme illustratifs). 0 prix en dur, ${GEO_DELAIS}, 0 numéro de téléphone (contact@axion-ia.com uniquement).
- LONGUEUR DÉTERMINANTE POUR LE RANG : développe EXACTEMENT les sections de l'outline fourni (une <h2> par entrée, dans l'ordre), **chacune de 130 à 190 mots** (${GEO_PARAGRAPHES}). Corps total visé : **900 à 1300 mots**. JAMAIS une section de 2 phrases. Développe pleinement, ne résume pas.
- Le keyword principal apparaît naturellement, sans répétition forcée (voir aussi la règle du H2 unique).
- NE PAS inclure de <h1> dans le corps (le titre est rendu séparément par la page).
- TABLEAU OBLIGATOIRE : inclus au moins un <table> avec <thead> et au moins 3 lignes, sans <caption> (titre du tableau dans un <h3> ou <p> juste avant), utile au lecteur (comparaison, étapes, critères de choix), sans aucun chiffre inventé (cellules qualitatives à défaut de chiffre sourcé).
- Sous CHAQUE <h2>, commence par une réponse autonome de 40-60 mots citable hors contexte, enveloppée dans <p data-aeo="answer">…</p>. Le développement suit.
- ANTI-MONOTONIE : alterne les formats. 2-3 encadrés <aside class="callout callout-info|callout-note|callout-warning"><p class="callout-label">…</p><p>…</p></aside>, 1-2 <blockquote>. Un chiffre-clé <aside class="ax-stat" data-aeo="stat"><span class="ax-stat-num">[chiffre sourcé]</span><span class="ax-stat-label">…</span></aside> UNIQUEMENT si un chiffre RÉEL et publiquement sourçable figure dans les faits fournis — sinon N'EN METS AUCUN (un encadré qualitatif vaut mieux qu'un chiffre inventé). Jamais plus de 3 paragraphes consécutifs sans élément visuel. ${EXCEPTION_EXEMPLE_HEURES}
- Inclure ≥ 2 liens externes <a href="https://…" rel="noopener noreferrer"> vers des sources d'autorité FR fournies (celles fournies dans le contexte ; jamais McKinsey, Gartner ni MIT de mémoire). Cite un chiffre inline SEULEMENT s'il provient d'une de ces sources publiques et reste attribué à ELLE. ${GEO_CHIFFRES} INTERDIT ABSOLU : fabriquer une statistique, ou attribuer un chiffre à des « données / mesures / étude internes Axion-IA », « n=… », « évaluations 20XX » (invérifiable → rejet E-E-A-T). En l'absence de chiffre réel, écris qualitativement (« nettement », « une large part »…). ${EXCEPTION_EXEMPLE_HEURES}
- ${GEO_DEFINITIONS} Un terme technique secondaire peut être encadré avec <span class="glossary-term" title="définition courte">terme</span>.
- INTERDIT (marketing-hype, doctrine § 21 — un seul de ces mots fait REJETER l'article) : « unique », « meilleur », « la meilleure », « leader », « n°1 », « révolutionnaire », « exceptionnel », « incroyable », « incontournable », « garanti », « sans risque », « instantané ». Écris factuel et sobre, sans superlatif.
- Output JSON strict : { bodyHtml }  (UNIQUEMENT le corps HTML des sections demandées, rien d'autre).`,
  "blog_article",
  "section",
);

/**
 * Libellé de public dans le sujet synthétisé. Depuis le 22/12, on ne vise plus les ETI ni les
 * grands groupes : ces deux valeurs (qui subsistent dans l'énumération) donnent un sujet « pour PME ».
 */
const LIBELLE_AUDIENCE_SUJET: Readonly<Record<string, string>> = {
  TPE: " pour TPE",
  PME: " pour PME",
  ETI: " pour PME",
  GRANDE_ENTREPRISE: " pour PME",
};

function synthesizeTopic(input: GeneratorBaseInput): string {
  if (input.primaryKeyword) return input.primaryKeyword;

  const sector =
    input.templateVariant === "audits"
      ? "audit IA"
      : input.templateVariant === "implementations"
        ? "implémentation IA"
        : "déploiement de l'IA";

  const audience = LIBELLE_AUDIENCE_SUJET[input.targetAudienceSize ?? "PME"] ?? " pour PME";

  const geo = input.anchorVilleSlug
    ? ` à ${input.anchorVilleSlug.replace(/-/g, " ")}`
    : input.anchorRegionSlug
      ? ` en ${input.anchorRegionSlug.replace(/-/g, " ")}`
      : " en France";

  return `${sector}${audience}${geo}`;
}

export const blogArticleGenerator: Generator = {
  contentType: "blog_article",

  async generate(input: GeneratorBaseInput): Promise<GeneratorOutput> {
    const topic = synthesizeTopic(input);
    const safeTopic = escapeLlmInput(topic, { maxLen: 140 });
    const safeIntent = escapeLlmInput(input.targetSearchIntent, { maxLen: 30 });
    const safeAudienceSize = escapeLlmInput(taillePourPrompt(input.targetAudienceSize), {
      maxLen: 30,
    });
    const sectorTagSlugs = input.kbSectorTagSlugs ?? [];
    // Mot-clé effectif pour les gates/SEO : primaryKeyword si présent, sinon le
    // topic synthétisé (les articles de campagne n'ont pas toujours de keyword).
    const effectiveKeyword = input.primaryKeyword ?? topic;

    // Refonte templates 2026-06-22 — expert interne choisi DÉTERMINISTIQUEMENT
    // (nom/titre fixés depuis la banque ; le LLM ne rédige que le texte).
    const expert = pickInternalExpert({
      contentType: input.contentType,
      templateVariant: input.templateVariant,
      audienceSize: input.targetAudienceSize,
      topic,
    });

    // 1. KB retrieve — hybride FTS centré sur le sujet + secteur
    const kbChunks = await kbRetrieve({
      query: `Axion-IA ${safeTopic} ${sectorTagSlugs.join(" ")}`,
      locale: "fr",
      k: 8,
      filters: {
        audiences: ["public"],
        types: ["industry_use_case", "case_study", "methodology", "guide"],
      },
      ...(sectorTagSlugs.length > 0 ? { sectorTagSlugs } : {}),
      mode: "hybrid",
    });

    const kbContext = kbChunks
      .map((c) => `[${c.type}] ${c.title}\n${c.excerpt ?? ""}`)
      .join("\n\n");

    // Sprint External Links Database 2026-05-22 — sélection 4 sources d'autorité
    // pour injection systématique (anti-hallucination + co-citation E-E-A-T).
    const externalLinksCtx = injectExternalLinks(input, { count: 4, minAuthority: 4 });

    // 2. ARCHITECTURE 3-APPELS
    let accumulatedCostUsd = 0;
    // Lot CG-L23 : sortie du plan restée coupée après relances → relecture humaine.
    let sortieTronquee = false;
    let lastTokensInput = 0;
    let lastTokensOutput = 0;
    let lastCitations: ReadonlyArray<{ url: string; title: string; publishedAt?: string }> = [];
    let lastPromptHash = ""; // P0-3 AI Act art. 50
    // P1-7 — Contexte glossaire IA injecté dans userPrompt.
    const glossaryContext = getGlossaryContext([input.primaryKeyword ?? topic].filter(Boolean));

    // PH3b — ancrage local (+ pain-matrix si profil commercial) APPENDU APRÈS les
    // directives. No-op (chaîne vide) si flag QUALITY_PROFILES_ENABLED OFF.
    const ph3Aug =
      buildPh3PromptAugmentation(input, { inclureGuide: false }) +
      consigneJourneeIA(
        topic,
        input.primaryKeyword,
        ...(input.secondaryKeywords ?? []),
        input.rssItemTitle,
        input.rssItemSummary,
      );

    type OutlineSection = { h2: string; brief: string };
    type PlanParsed = {
      title: string;
      metaTitle: string;
      metaDescription: string;
      slug: string;
      directAnswer: string;
      faq: ReadonlyArray<{ q: string; a: string }>;
      tags: ReadonlyArray<string>;
      keyTakeaway?: string;
      expertTake?: string;
      outline: ReadonlyArray<OutlineSection>;
    };
    type BlogArticleParsed = Omit<PlanParsed, "outline"> & { bodyHtml: string };

    // ── APPEL 1 — PLAN (une seule fois) ──────────────────────────────────────
    const planSystem =
      avecConsigneContenuUtile(
        applySystemPromptOverride(SYSTEM_PROMPT_PLAN, input.templateOverride, "blog_article"),
        "plan",
      ) +
      getIntentPromptAddendum(input.targetSearchIntent) +
      ph3Aug +
      // Fait financement OPCO/France Travail — self-gaté Phase B ("" en Phase A),
      // mentionné par le LLM uniquement si le sujet touche aux formations.
      getFinancingPromptFact();
    const planUserPrompt = `Prépare le PLAN d'un article de blog Axion-IA sur le sujet : "${safeTopic}".
Intent : ${safeIntent}.
Audience cible : ${safeAudienceSize}.

## Sources internes Axion-IA (à exploiter en priorité)
${kbContext}
${glossaryContext ? `\n${glossaryContext}` : ""}
## Avis d'expert
"expertTake" = une prise de position de ${expert.name} (${expert.title}) : perspective d'expert concise et utile sur le sujet, sans chiffre inventé.${blocFichesGuide(input)}
${consigneAngle(input.jobId)}
${consigneContenuUtile("plan")}
${sectionConsignePlan(input)}${sectionChiffresVerifies()}## Output attendu (JSON)
{ title, metaTitle, metaDescription, slug, directAnswer, faq:[{q,a}×5 à 8], tags, keyTakeaway, expertTake, outline:[{h2,brief}×8] }`;

    let plan: PlanParsed | null = null;
    let dernierPlanTronque = false;
    let defautsTitres: string[] = [];
    let defautsFaq: string[] = [];
    // Plan dont seule la FAQ est à corriger : repris si le 2e essai échoue ou rend de moins bons titres.
    let planSecours: { plan: PlanParsed; tronque: boolean } | null = null;
    for (let planAttempt = 0; planAttempt < 2 && !plan; planAttempt++) {
      let planResult: Awaited<ReturnType<typeof routerGenerate>>;
      try {
        planResult = await generateAvecRelance(
          routerGenerate,
          {
            jobId: input.jobId,
            contentType: "blog_article",
            role: "text",
            blogClaudeRole: "ecriture",
            responseFormatJson: true,
            systemPrompt: planSystem,
            userPrompt:
              planAttempt === 0
                ? planUserPrompt
                : `${planUserPrompt}\n\n## Correction\nLe "title" et le "metaTitle" DOIVENT couvrir le sujet "${safeTopic}" (title de 45 à 70 caractères ; metaTitle de 38 à 45 caractères, sans « Axion-IA » ; « IA » accepté pour « intelligence artificielle »).${consigneCorrectionTitres(defautsTitres)}${defautsFaq.length ? `\nFAQ : ${defautsFaq.join(" ; ")}.` : ""}`,
            maxTokens: jetonsDuSecondEssai(
              maxTokensChemin("blog_article", 2600, MAX_TOKENS_PLAN_CLAUDE),
              planAttempt > 0 && dernierPlanTronque,
              plafondRelanceEcriture("blog_article"),
            ),
            temperature: 0.6,
          },
          { controleMeta: true, coutDejaEngageUsd: accumulatedCostUsd },
        );
      } catch (err) {
        // Chemin Claude : JSON coupé par max_tokens = échec de plan (2e essai), comme OpenAI.
        if (estSortieJsonTronquee(err)) {
          // Le plan tronqué est facturé : il compte dans le cumul du job.
          accumulatedCostUsd += coutErreurTronquee(err);
          dernierPlanTronque = true;
          continue;
        }
        throw err;
      }
      dernierPlanTronque = false;
      accumulatedCostUsd += planResult.costUsd;
      sortieTronquee = planResult.tronque === true;
      lastTokensInput += planResult.tokensInput;
      lastTokensOutput += planResult.tokensOutput;
      lastCitations = planResult.citations ?? lastCitations;
      let candidate: PlanParsed;
      try {
        candidate = parseLlmJson<PlanParsed>(planResult.output);
      } catch {
        continue;
      }
      // Gate title keyword (une réparation max — sinon on accepte tel quel, le
      // seoScore pénalisera). Matching robuste IA⇄intelligence artificielle.
      const titleOk = keywordPresentInText(effectiveKeyword, candidate.title ?? "");
      // metaTitle gate LENIENT — seulement si un primaryKeyword explicite est
      // garanti (les articles de campagne n'en ont pas toujours).
      const mt = (candidate.metaTitle ?? "").trim();
      const mtOk =
        !input.primaryKeyword ||
        (mt.length >= 15 && keywordPresentInText(input.primaryKeyword, mt));
      defautsTitres = decrireDefautsTitres(candidate, { motCle: effectiveKeyword });
      defautsFaq = defautsFaqGeo(candidate.faq);
      const titresOk = titleOk && mtOk && defautsTitres.length === 0;
      const borne: PlanParsed = { ...candidate, faq: borneFaqGeo(candidate.faq) };
      if (titresOk && (defautsFaq.length === 0 || planAttempt === 1)) plan = borne;
      else if (titresOk) planSecours = { plan: borne, tronque: sortieTronquee };
      else if (planAttempt === 1 && !planSecours) plan = borne;
    }
    if (!plan && planSecours) {
      plan = planSecours.plan;
      sortieTronquee = planSecours.tronque;
    }
    if (!plan) {
      // Chemin Claude : deux plans tronqués payés — un rejeu BullMQ en repayerait deux de plus.
      if (dernierPlanTronque) {
        throw new UnrecoverableError("blog-article: plan tronqué (max_tokens) après 2 tentatives");
      }
      // Chemin Claude : tout échec final de plan (illisible ou tronqué) est non relançable.
      if (interrupteurBlogClaude()) {
        throw new UnrecoverableError("blog-article: plan invalide après 2 tentatives");
      }
      throw new Error("blog-article: plan invalide après 2 tentatives");
    }
    await logStep(
      input.jobId,
      "plan_generated",
      `Plan OK — ${plan.outline?.length ?? 0} sections, title ${(plan.title ?? "").length} car, cost $${accumulatedCostUsd.toFixed(4)}`,
      { sections: plan.outline?.length ?? 0, titleLen: (plan.title ?? "").length },
    );

    const outlineText = (plan.outline ?? [])
      .map((s, i) => `${i + 1}. ${s.h2} — ${s.brief}`)
      .join("\n");

    // ── APPEL 2 — EXPANSION (boucle qualité, max MAX_QUALITY_ITERATIONS) ──────
    let iteration = 0;
    let parsed: BlogArticleParsed | null = null;
    let prevFeedback = "";
    const expandSystem =
      avecConsigneContenuUtile(
        applySystemPromptOverride(
          SYSTEM_PROMPT_EXPAND,
          input.templateOverride,
          "blog_article",
          "section",
        ),
        "corps",
      ) +
      getIntentPromptAddendum(input.targetSearchIntent) +
      ph3Aug +
      getFinancingPromptFact();

    while (iteration < MAX_QUALITY_ITERATIONS) {
      const retourDePasse = consigneDePasse(input.improvementFeedback, prevFeedback);
      const feedbackSection = retourDePasse
        ? `\n\n## Retour qualité passe précédente\n${retourDePasse}\nCorrige impérativement ces points.`
        : "";

      // ARCHI 3-APPELS : l'expansion développe l'outline en 2 tranches de 4
      // sections (chunkSize 4) → chaque appel a moins à écrire → sections plus
      // denses → corps long. Le helper concatène le HTML des tranches.
      lastPromptHash = hashPrompt(planSystem + expandSystem + outlineText + retourDePasse);
      const expandResult = await expandOutlineChunked({
        jobId: input.jobId,
        contentType: "blog_article",
        blogClaudeRole: "ecriture",
        outline: plan.outline ?? [],
        chunkSize: 4,
        expandSystem,
        maxTokens: maxTokensChemin(
          "blog_article",
          5000,
          MAX_TOKENS_EXPANSION_CLAUDE,
          input.templateOverride?.maxTokens,
        ),
        temperature: input.templateOverride?.temperature ?? (iteration === 0 ? 0.7 : 0.5),
        buildUserPrompt: ({ chunkText, isFirst, isLast }) =>
          `Rédige le CORPS HTML (sections de l'article) sur le sujet : "${safeTopic}" (intent ${safeIntent}, audience ${safeAudienceSize}).
${isFirst ? "Ce sont les PREMIÈRES sections de l'article." : "Suite de l'article (ne répète pas l'introduction)."}${isLast ? " Ce sont les DERNIÈRES sections." : ""}

## Sections à développer MAINTENANT (une <h2> par entrée, dans l'ordre, 130-190 mots chacune)
${chunkText}

## Sources internes Axion-IA (grounding obligatoire)
${kbContext}
${externalLinksCtx.markdownSection}${feedbackSection}
${glossaryContext ? `\n${glossaryContext}` : ""}
${consigneContenuUtile("corps")}${blocFichesGuide(input)}
## Output attendu (JSON)
{ bodyHtml }  (UNIQUEMENT les <h2> de CES sections, rien d'autre)`,
      });

      accumulatedCostUsd += expandResult.costUsd;
      lastTokensInput += expandResult.tokensInput;
      lastTokensOutput += expandResult.tokensOutput;
      iteration++;

      const { outline: _outline, ...planRest } = plan;
      parsed = { ...planRest, bodyHtml: expandResult.bodyHtml };

      if (!parsed.bodyHtml.trim()) {
        prevFeedback =
          "Le corps généré était vide. Retourne UNIQUEMENT { bodyHtml } avec les <h2> des sections demandées.";
        if (accumulatedCostUsd >= BUDGET_CAP_USD || iteration >= MAX_QUALITY_ITERATIONS) {
          await logStep(
            input.jobId,
            "quality_loop_cap_reached",
            `Expansion vide après ${iteration} passes`,
            { accumulatedCostUsd, iteration },
          );
          break;
        }
        continue;
      }

      // Score pour décider de boucler
      const bodyText = (parsed.bodyHtml ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
      const _bh = parsed.bodyHtml ?? "";
      const internalLinkCount =
        (_bh.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length +
        (_bh.match(/\[.*?\]\(\/[^)]+\)/g) ?? []).length;
      const citationCount = (_bh.match(/<a\b[^>]*href="https?:\/\//gi) ?? []).length;
      const readability = computeReadabilityFr(bodyText);
      const seo = computeSeoScore({
        title: parsed.title ?? "",
        metaDescription: parsed.metaDescription ?? "",
        bodyHtml: parsed.bodyHtml ?? "",
        bodyText,
        auxBodyText: buildAuxBodyText({
          directAnswer: parsed.directAnswer,
          faq: parsed.faq,
          keyTakeaway: parsed.keyTakeaway,
        }),
        directAnswer: parsed.directAnswer,
        faqCount: (parsed.faq ?? []).length,
        internalLinkCount,
        citationCount,
        primaryKeyword: effectiveKeyword,
        motCleNaturel: true,
        searchIntent: input.targetSearchIntent,
        ...articlePageSeoDefaults(parsed.slug ?? "", "blog_article"),
      });

      const doctrine = await checkDoctrine(bodyText);
      const qualityScore = qualityFromScores(seo.score, readability.score, doctrine.passed);

      if (qualityScore >= QUALITY_THRESHOLD && wordCount >= MIN_WORD_COUNT) {
        await logStep(
          input.jobId,
          "quality_loop_pass",
          `Expansion ${iteration} — score ${qualityScore}/100, mots ${wordCount}, cost $${accumulatedCostUsd.toFixed(4)}`,
          { qualityScore, seoScore: seo.score, readabilityScore: readability.score, wordCount },
        );
        break;
      }

      if (accumulatedCostUsd >= BUDGET_CAP_USD) {
        await logStep(
          input.jobId,
          "quality_loop_budget_cap_reached",
          `Budget cap $${BUDGET_CAP_USD} atteint après ${iteration} expansions — score ${qualityScore}/100`,
          { qualityScore, accumulatedCostUsd, iteration },
        );
        break;
      }

      if (iteration >= MAX_QUALITY_ITERATIONS) {
        await logStep(
          input.jobId,
          "quality_loop_cap_reached",
          `Cap ${MAX_QUALITY_ITERATIONS} expansions atteint — score final ${qualityScore}/100`,
          { qualityScore, seoScore: seo.score, readabilityScore: readability.score, wordCount },
        );
        break;
      }

      // Feedback ciblé pour la prochaine expansion
      const issues: string[] = [];
      if (seo.score < 60)
        issues.push("densité keyword insuffisante + liens d'autorité + directAnswer trop court");
      if (readability.score < 60) issues.push("phrases trop longues");
      if (!doctrine.passed) {
        const violations = doctrine.blockingViolations.map((v) => v.pattern).join(", ");
        issues.push(`violations doctrine : ${violations}`);
      }
      if (wordCount < MIN_WORD_COUNT)
        issues.push(
          `corps trop court (${wordCount} mots, minimum ${MIN_WORD_COUNT}) — développe CHAQUE section de l'outline en 130-190 mots (réponse, critères, étapes, erreurs), sans rien inventer`,
        );
      prevFeedback = `Score ${qualityScore}/100 insuffisant (SEO=${seo.score}, lisibilité=${readability.score}). Améliore : ${issues.join(" ; ")}.`;
    }

    if (!parsed) {
      throw new Error("blog-article: aucun corps valide après expansion");
    }

    // 3. Sanitize HTML final + section Sources déterministe + liens internes
    parsed = { ...parsed, bodyHtml: sanitizeContentGenHtmlSansH1(parsed.bodyHtml ?? "") };
    // CORRECTIF INTENT 2026-06-25 : pose les liens d'autorité de façon
    // DÉTERMINISTE (section « Sources ») avant le comptage, garantissant
    // citationCount ≥ liens sélectionnés (indépendant de Perplexity). Idempotent.
    parsed = {
      ...parsed,
      bodyHtml: appendSourcesSection(parsed.bodyHtml, externalLinksCtx.links),
    };
    parsed = {
      ...parsed,
      bodyHtml: injectInternalLinks(parsed.bodyHtml, effectiveKeyword),
    };

    const bodyText = parsed.bodyHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
    const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));
    const mentionedCities = extractMentionedCitiesFromText(bodyText, { maxCities: 20 });

    // 4. Checks finaux (résultats définitifs)
    const finalInternalLinkCount =
      (parsed.bodyHtml.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length +
      (parsed.bodyHtml.match(/\[.*?\]\(\/[^)]+\)/g) ?? []).length;
    const finalCitationCount = (parsed.bodyHtml.match(/<a\b[^>]*href="https?:\/\//gi) ?? []).length;
    const readability = computeReadabilityFr(bodyText);
    const doctrine = await checkDoctrine(bodyText);
    const seo = computeSeoScore({
      title: parsed.title ?? "",
      metaDescription: parsed.metaDescription ?? "",
      bodyHtml: parsed.bodyHtml,
      bodyText,
      auxBodyText: buildAuxBodyText({
        directAnswer: parsed.directAnswer,
        faq: parsed.faq,
        keyTakeaway: parsed.keyTakeaway,
      }),
      directAnswer: parsed.directAnswer,
      faqCount: (parsed.faq ?? []).length,
      internalLinkCount: finalInternalLinkCount,
      citationCount: finalCitationCount,
      primaryKeyword: effectiveKeyword,
      motCleNaturel: true,
      searchIntent: input.targetSearchIntent,
      ...articlePageSeoDefaults(parsed.slug ?? "", "blog_article"),
    });

    const qualityScore = qualityFromScores(seo.score, readability.score, doctrine.passed);

    const soft404 = evaluateSoft404({
      wordCount,
      hasFullLocalBusinessJsonLd: false,
      hasLocalCase: !!input.anchorVilleSlug,
      faqCount: (parsed.faq ?? []).length,
    });

    const indexationTier: GeneratorOutput["indexationTier"] = soft404.isSoft404
      ? "tier_3_noindex_nofollow"
      : // Gate de substance (2026-06-25) : pas d'indexation tier_1 sans grounding
        // KB réel (kbChunks > 0) → un article non ancré reste noindex (anti-HCU).
        doctrine.passed && qualityScore >= 70 && kbChunks.length > 0
        ? "tier_1_indexable"
        : doctrine.passed && qualityScore >= 55
          ? "tier_2_noindex_follow"
          : "tier_3_noindex_nofollow";

    const expertQuote = buildExpertQuote(expert, parsed.expertTake);

    return {
      title: parsed.title ?? "",
      metaTitle: parsed.metaTitle ?? "",
      metaDescription: parsed.metaDescription ?? "",
      slug: parsed.slug ?? "",
      directAnswer: parsed.directAnswer ?? "",
      bodyHtml: parsed.bodyHtml,
      bodyText,
      faq: (parsed.faq ?? []).map((q) => ({ question: q.q, answer: q.a })),
      tags: parsed.tags ?? [],
      // Refonte templates 2026-06-22 — point clé + avis d'expert interne. Le
      // nom/titre sont fixés par la banque (jamais le LLM) ; buildExpertQuote
      // renvoie undefined si le texte est vide → bloc non rendu.
      ...(parsed.keyTakeaway?.trim() ? { keyTakeaway: parsed.keyTakeaway.trim() } : {}),
      ...(expertQuote ? { expertQuote } : {}),
      indexationTier,
      qualityScore,
      seoScore: seo.score,
      readabilityScore: readability.score,
      wordCount,
      ...(plan?.outline?.length ? { plannedH2Count: plan.outline.length } : {}),
      ...(sortieTronquee ? { sortieTronquee: true } : {}),
      readingTimeMinutes,
      totalTokens: lastTokensInput + lastTokensOutput,
      totalCostUsd: accumulatedCostUsd,
      citations: lastCitations,
      promptHash: lastPromptHash,
      selectedExternalLinkIds: externalLinksCtx.ids,
      // H2 — traçabilité KB : quels faits ont nourri cet article.
      kbEntryIds: kbChunks.map((c) => c.entryId),
      mentionedCities,
    };
  },
};
