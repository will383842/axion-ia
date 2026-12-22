/**
 * Generator — page FAQ standalone dédiée.
 *
 * Produit une page de questions-réponses dense sur un thème métier Axion-IA.
 * Format : 10-15 Q/A ciblant les intentions People-Also-Ask Google + AEO.
 * Sortie DB : bodyHtml pour la page dédiée /faq/[slug] + faq[] pour FAQPage JSON-LD.
 */

import { POSITION_COURTE } from "@/server/content-gen/brand/slogans-generateurs";
import { REGLE_TITRES_PROMPT, decrireDefautsTitres } from "../shared/titre-unique";
import { taillePourPrompt } from "@/server/content-gen/brand/positionnement";
import { generate as routerGenerate } from "../providers/provider-router";
import { maxTokensChemin } from "../providers/blog-claude-budgets";
import { hashPrompt } from "../provenance/provenance-logger";
import { retrieve as kbRetrieve } from "../kb-client";
import { computeReadabilityFr } from "../quality/readability";
import {
  articlePageSeoDefaults,
  qualityFromScores,
  appendSourcesSection,
} from "../quality/article-quality";
import { computeSeoScore, buildAuxBodyText } from "../quality/seo-score";
import { checkDoctrine } from "../quality/doctrine-check";
import { evaluateSoft404 } from "../quality/soft-404-gate";
import { sanitizeContentGenHtml } from "../shared/html-sanitizer";
import { parseLlmJson } from "../shared/parse-llm-json";
import { generateAvecRelance } from "../shared/relance-sortie";
import { escapeLlmInput } from "../shared/prompt-input-escape";
import { logStep } from "../shared/generation-log";
import { consigneDePasse, regleTitreActuel } from "./consigne-passe";
import type { Generator, GeneratorBaseInput, GeneratorOutput } from "./types";
import { injectBrandVoice } from "../brand/brand-voice";
import { consigneAngle } from "../brand/positionnement";
import { avecConsigneContenuUtile, consigneContenuUtile } from "../brand/consigne-contenu-utile";
import { REGLE_CHIFFRES_SOURCES, sectionChiffresVerifies } from "../kb/chiffres-verifies";
import { pickInternalExpert, buildExpertQuote } from "../brand/expert-bank";
import { getGlossaryContext } from "../brand/glossary-context";
import { blocFichesGuide } from "./branchement-guide";
import { injectInternalLinks } from "../links/internal-link-catalog";
import { injectExternalLinks } from "../links/external-links-injector";
import { getIntentPromptAddendum } from "../shared/intent-prompt-adapter";
import { extractMentionedCitiesFromText } from "@/lib/geo/extract-mentioned-cities";

const QUALITY_THRESHOLD = 55;
const MAX_QUALITY_ITERATIONS = 2;
const BUDGET_CAP_USD = 0.1;

const SYSTEM_PROMPT = injectBrandVoice(
  `Tu rédiges pour Axion-IA.com (article signé Williams Jullin ; aucun prénom de persona dans le texte).
${POSITION_COURTE}
Produis une page FAQ complète en français optimisée AEO/SEO 2026. Règles absolues :
- 10 à 15 questions réelles posées par des dirigeants PME sur l'IA en entreprise.
- Chaque réponse : 3-6 phrases, directes, sans jargon inutile, ancrées sur Axion-IA.
- Couvre : coûts, délais, ROI, risques, formations, cas d'usage, obligations légales IA Act.
- 0 numéro de téléphone : contact@axion-ia.com uniquement.
- 0 prix en dur, 0 promesses de délais chiffrés.
- bodyHtml = intro thématique HTML (2-3 paragraphes) — les Q/A vont dans faq[].
- Sous CHAQUE <h2>, commence la section par une réponse autonome de 40 à 60 mots, en une phrase complète qui répond directement au titre de la section et reste citable hors contexte. Enveloppe-la dans <p data-aeo="answer">…</p>. Le reste du développement suit ensuite.
- ${REGLE_CHIFFRES_SOURCES}
- À la première occurrence d'un terme technique, encadre-le avec <dfn> ou <span class="glossary-term" title="définition courte">terme</span>.
- Quand c'est pertinent (1 à 2 max), utilise un encadré : <aside class="callout callout-warning"><p class="callout-label">Attention</p><p>…</p></aside>. Variantes de classe : callout-info, callout-note, callout-warning, callout-danger.
${REGLE_TITRES_PROMPT}
- "metaDescription": "OBLIGATOIREMENT 140 à 160 caractères (compte les espaces), phrase complète avec bénéfice clair + keyword naturel. NE JAMAIS sous 140 caractères : développe jusqu'à la fourchette. NE PAS dépasser 160."
- "directAnswer": "OBLIGATOIREMENT 40 à 60 mots (ni moins, ni plus), réponse directe autonome citable seule par une IA. NE JAMAIS sous 40 mots."
- INTERDIT (marketing-hype, doctrine §21 — un seul de ces mots fait REJETER le contenu) : « unique », « meilleur », « la meilleure », « leader », « n°1 », « révolutionnaire », « exceptionnel », « incroyable », « incontournable », « garanti », « sans risque », « instantané ». Reste factuel et sobre.
- "keyTakeaway": 1 à 2 phrases = LE point clé à retenir (synthèse autonome, citable telle quelle par une IA).
- "expertTake": 1 à 2 phrases = prise de position d'expert (perspective/insight concret), SANS statistique inventée, signée par l'expert nommé dans le prompt utilisateur.
- Output JSON strict : { title, metaTitle, metaDescription, slug, directAnswer, bodyHtml, faq:[{q,a}×10-15], tags, keyTakeaway, expertTake }`,
  "faq_standalone",
);

function synthesizeFaqTopic(input: GeneratorBaseInput): string {
  if (input.primaryKeyword) return input.primaryKeyword;

  const sector =
    input.templateVariant === "audits"
      ? "audit IA en entreprise"
      : input.templateVariant === "implementations"
        ? "implémentation IA en entreprise"
        : "formation IA en entreprise";

  const geo = input.anchorVilleSlug
    ? ` ${input.anchorVilleSlug.replace(/-/g, " ")}`
    : input.anchorRegionSlug
      ? ` ${input.anchorRegionSlug.replace(/-/g, " ")}`
      : "";

  return `${sector}${geo}`;
}

export const faqStandaloneGenerator: Generator = {
  contentType: "faq_standalone",

  async generate(input: GeneratorBaseInput): Promise<GeneratorOutput> {
    const topic = synthesizeFaqTopic(input);
    const safeTopic = escapeLlmInput(topic, { maxLen: 140 });
    const safeAudienceSize = escapeLlmInput(taillePourPrompt(input.targetAudienceSize, "PME"), {
      maxLen: 30,
    });
    const sectorTagSlugs = input.kbSectorTagSlugs ?? [];

    // Refonte templates 2026-06-22 — expert interne choisi DÉTERMINISTIQUEMENT
    // (nom/titre fixés depuis la banque ; le LLM ne rédige que le texte).
    const expert = pickInternalExpert({
      contentType: input.contentType,
      templateVariant: input.templateVariant,
      audienceSize: input.targetAudienceSize,
      topic,
    });

    const kbChunks = await kbRetrieve({
      query: `Axion-IA FAQ ${safeTopic} ${sectorTagSlugs.join(" ")}`,
      locale: "fr",
      k: 10,
      filters: {
        audiences: ["public"],
        types: ["industry_use_case", "case_study", "methodology", "faq", "guide"],
      },
      ...(sectorTagSlugs.length > 0 ? { sectorTagSlugs } : {}),
      mode: "hybrid",
    });

    const kbContext = kbChunks
      .map((c) => `[${c.type}] ${c.title}\n${c.excerpt ?? ""}`)
      .join("\n\n");

    // Sprint External Links Database 2026-05-22 — 4 sources d'autorité injectées.
    const externalLinksCtx = injectExternalLinks(input, { count: 4, minAuthority: 4 });

    let iteration = 0;
    let accumulatedCostUsd = 0;
    // Lot CG-L23 : dernière sortie restée coupée après relances → relecture humaine.
    let sortieTronquee = false;
    let lastOutput = "";
    type FaqStandaloneParsed = {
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
    };
    let parsed: FaqStandaloneParsed | null = null;
    let lastTokensInput = 0;
    let lastTokensOutput = 0;
    let lastCitations: ReadonlyArray<{ url: string; title: string; publishedAt?: string }> = [];
    let prevFeedback = "";
    let lastPromptHash = ""; // P0-3 AI Act art. 50
    const glossaryContext = getGlossaryContext(
      [input.primaryKeyword ?? topic].filter((k): k is string => !!k),
    );

    while (iteration < MAX_QUALITY_ITERATIONS) {
      const retourDePasse = consigneDePasse(input.improvementFeedback, prevFeedback);
      const feedbackSection = retourDePasse
        ? `\n\n## Retour qualité passe précédente\n${retourDePasse}\nCorrige impérativement ces points.${regleTitreActuel(input)}`
        : "";

      const userPrompt = `Génère une page FAQ Axion-IA sur le thème : "${safeTopic}".
Audience cible : ${safeAudienceSize}.

## Sources internes Axion-IA (à citer en priorité)
${kbContext}
${externalLinksCtx.markdownSection}${feedbackSection}
${glossaryContext ? `\n${glossaryContext}` : ""}
${consigneAngle(input.jobId)}
${sectionChiffresVerifies()}${blocFichesGuide(input)}
## Avis d'expert
"expertTake" = une prise de position de ${expert.name} (${expert.title}) : perspective d'expert concise et utile sur le sujet, sans chiffre inventé.
${consigneContenuUtile("questions")}

## Output attendu (JSON)
{ title, metaTitle, metaDescription, slug, directAnswer, bodyHtml, faq:[{q,a}×10-15], tags, keyTakeaway, expertTake }`;

      lastPromptHash = hashPrompt(
        SYSTEM_PROMPT + getIntentPromptAddendum(input.targetSearchIntent) + userPrompt,
      );

      const llmResult = await generateAvecRelance(
        routerGenerate,
        {
          jobId: input.jobId,
          contentType: "faq_standalone",
          role: "text",
          blogClaudeRole: "court",
          systemPrompt: avecConsigneContenuUtile(
            SYSTEM_PROMPT + getIntentPromptAddendum(input.targetSearchIntent),
            "questions",
          ),
          userPrompt,
          maxTokens: maxTokensChemin("faq_standalone", 5000, 12_500),
          temperature: 0.6,
        },
        { controleMeta: true, coutDejaEngageUsd: accumulatedCostUsd },
      );

      accumulatedCostUsd += llmResult.costUsd;

      lastTokensInput = llmResult.tokensInput;
      lastTokensOutput = llmResult.tokensOutput;
      lastCitations = llmResult.citations ?? [];
      lastOutput = llmResult.output;
      iteration++;

      try {
        parsed = parseLlmJson<FaqStandaloneParsed>(lastOutput);
        sortieTronquee = llmResult.tronque === true;
      } catch {
        prevFeedback =
          "La réponse précédente n'était pas du JSON valide. Retourne UNIQUEMENT un objet JSON valide.";
        if (accumulatedCostUsd >= BUDGET_CAP_USD) break;
        continue;
      }

      if (!parsed) continue;

      // P1-2 — Gate keyword dans H1 (faq-standalone, si primaryKeyword défini).
      if (input.primaryKeyword) {
        const kw = input.primaryKeyword.toLowerCase();
        const h1Match = /<h1[^>]*>(.*?)<\/h1>/i.exec(parsed.bodyHtml ?? "");
        const h1Text = (h1Match?.[1] ?? "").replace(/<[^>]+>/g, "").toLowerCase();
        if (!h1Text.includes(kw.slice(0, 25))) {
          prevFeedback = `H1 "${h1Match?.[1] ?? "(absent)"}" ne contient pas le keyword "${input.primaryKeyword}". Le keyword DOIT apparaître dans le H1.`;
          if (accumulatedCostUsd >= BUDGET_CAP_USD || iteration >= MAX_QUALITY_ITERATIONS) break;
          continue;
        }
      }

      // Gate metaTitle LENIENT — snippet SERP faible si metaTitle vide ou sans
      // mot-clé. Appliqué uniquement si primaryKeyword est défini.
      {
        const mt = (parsed.metaTitle ?? "").trim();
        const mtSansMotCle = input.primaryKeyword
          ? mt.length < 15 || !mt.toLowerCase().includes(input.primaryKeyword.toLowerCase())
          : false;
        const defautsTitres = decrireDefautsTitres(parsed, { motCle: input.primaryKeyword });
        if (mtSansMotCle || defautsTitres.length > 0) {
          prevFeedback = `Titres à corriger, sans rien couper (phrases entières) : metaTitle "${mt || "(vide)"}"${input.primaryKeyword ? ` doit contenir le mot-clé "${input.primaryKeyword}"` : ""} ; ${defautsTitres.join(" ; ") || "aucun autre défaut"}.`;
          if (accumulatedCostUsd >= BUDGET_CAP_USD || iteration >= MAX_QUALITY_ITERATIONS) break;
          continue;
        }
      }

      const faqCount = (parsed.faq ?? []).length;
      const bodyText = (parsed.bodyHtml ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const doctrine = await checkDoctrine(
        bodyText + " " + (parsed.faq ?? []).map((f) => f.a).join(" "),
      );

      await logStep(
        input.jobId,
        "quality_loop_pass",
        `Pass ${iteration} — ${faqCount} Q/A, doctrine: ${doctrine.passed}`,
        { faqCount, doctrineOk: doctrine.passed },
      );

      if (faqCount >= 10 && doctrine.passed) break;
      if (accumulatedCostUsd >= BUDGET_CAP_USD) break;

      const issues: string[] = [];
      if (faqCount < 10) issues.push(`seulement ${faqCount} questions — minimum 10 requises`);
      if (!doctrine.passed) {
        issues.push(
          `violations doctrine : ${doctrine.blockingViolations.map((v) => v.pattern).join(", ")}`,
        );
      }
      prevFeedback = `Insuffisant. Améliore : ${issues.join(" ; ")}.`;
    }

    if (!parsed) {
      throw new Error("faq-standalone: aucun output valide après quality loop");
    }

    parsed = { ...parsed, bodyHtml: sanitizeContentGenHtml(parsed.bodyHtml ?? "") };
    // Citations déterministes (2026-06-25) : sans liens d'autorité dans le body,
    // l'intent informational échoue (« 0/3 citations ») → needs_review. On pose
    // la section Sources comme pour blog-from-keywords. Idempotent.
    parsed = {
      ...parsed,
      bodyHtml: appendSourcesSection(parsed.bodyHtml, externalLinksCtx.links),
    };
    // P1-12 — Liens internes contextuels.
    if (input.primaryKeyword ?? topic) {
      parsed = {
        ...parsed,
        bodyHtml: injectInternalLinks(parsed.bodyHtml, input.primaryKeyword ?? topic),
      };
    }

    const bodyText = parsed.bodyHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
    const faqCount = (parsed.faq ?? []).length;
    // Mesure 2026-06-25 : le body REND des liens internes (injectInternalLinks +
    // appendSourcesSection ci-dessus) mais leur compte n'était pas transmis au
    // scorer → 0/6 « Internal links » à tort (même classe de bug que le word-count).
    // Miroir exact de qa-derived/blog-from-rss : <a href="/…"> + markdown […](/…).
    const finalInternalLinkCount =
      (parsed.bodyHtml.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length +
      (parsed.bodyHtml.match(/\[.*?\]\(\/[^)]+\)/g) ?? []).length;
    const mentionedCities = extractMentionedCitiesFromText(bodyText, { maxCities: 20 });
    const readingTimeMinutes = Math.max(1, Math.round((wordCount + faqCount * 50) / 200));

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
      faqCount,
      internalLinkCount: finalInternalLinkCount,
      primaryKeyword: input.primaryKeyword ?? topic,
      searchIntent: input.targetSearchIntent,
      ...articlePageSeoDefaults(parsed.slug ?? "", "faq_standalone"),
    });

    const qualityScore = qualityFromScores(seo.score, readability.score, doctrine.passed);

    const soft404 = evaluateSoft404({
      wordCount,
      hasFullLocalBusinessJsonLd: false,
      hasLocalCase: !!input.anchorVilleSlug,
      faqCount,
    });

    const indexationTier: GeneratorOutput["indexationTier"] = soft404.isSoft404
      ? "tier_3_noindex_nofollow"
      : doctrine.passed && qualityScore >= QUALITY_THRESHOLD
        ? "tier_1_indexable"
        : "tier_2_noindex_follow";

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
      readingTimeMinutes,
      totalTokens: lastTokensInput + lastTokensOutput,
      ...(sortieTronquee ? { sortieTronquee: true } : {}),
      totalCostUsd: accumulatedCostUsd,
      citations: lastCitations,
      promptHash: lastPromptHash,
      selectedExternalLinkIds: externalLinksCtx.ids,
      mentionedCities,
    };
  },
};
