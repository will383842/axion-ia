/**
 * Content Generator — guide pilier 2-step pipeline (Batch 3.C audit
 * 2026-05-15 P0-6 / spec § 6.4 master prompt v2.5).
 *
 * Refacto Option B (audit reco 2026-05-15) : refactorisé du stub-délégation
 * landing-ville en pipeline 2-step propre, stockage outline dans
 * `outputJsonRaw.outline` (pas de migration Prisma — `faqJson Json?` réutilisé
 * pour stocker { outline, faq } combinés).
 *
 * Pipeline :
 *   1. Step 1 : LLM outline call → JSON { sections: [{position, title, brief}] }
 *      (cible 8-15 sections, contraint 6-15 hard cap)
 *   2. (V1 auto-approve, pas de STOP & ASK Will — § 24.4 master prompt :
 *      Q13 Manon est le seul gate humain, le reste avance sans demande)
 *   3. Step 2 : Per-section LLM calls séquentiels — chaque section génère
 *      son texte (~250-450 mots) à partir du brief + contexte KB partagé
 *   4. Assembly : un `<h2 id="etape-N">Étape N : Title</h2>` par section. Cette
 *      forme HTML n'est PAS reconnue par `parseStepsFromBody` du loader
 *      /fr/guides/[slug] : aucun JSON-LD HowTo n'en découle. Avec
 *      `CONTENU_GUIDES_H1_V1=true`, chaque `<h2>` porte aussi un marqueur d'étape.
 *   5. Quality checks identiques (doctrine + readability + SEO + intent)
 *   6. Coûts cumulés step 1 + N×step 2 (typically 8-12 LLM calls = 8-12×
 *      coût d'un blog standard)
 *
 * Word count cible ≥ 2000 mots (8 sections × 300 mots min).
 *
 * Coût estimé : ~$0.04-0.10 par guide (12 sections × $0.005-0.008/section
 * gpt-4o-mini). Cap monthly via cost-tracker.assertCostCapAvailable() (par
 * provider, pas par contentType — le quality_loop monthlyBudgetCapUsd se
 * superpose pour les re-passes).
 *
 * Échec : si step 1 (outline) fail → throw, le job repart sur retry BullMQ.
 * Si une seule step 2 fail → soft : on continue avec un placeholder section
 * un corps vide (aucun texte « indisponible » dans l'article) pour ne pas perdre les
 * sections déjà générées (gaspillage tokens). Le job est marqué
 * `qualityScore -= 10` par section en échec, et le guide est forcé en
 * tier_3 sous le seuil de qualité : il part en relecture (le corps vide n'est plus
 * repéré par le détecteur de texte d'administration).
 */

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
import { computeSeoScore } from "../quality/seo-score";
import { checkDoctrine } from "../quality/doctrine-check";
import { sanitizeContentGenHtmlSansH1 } from "../shared/html-sanitizer";
import { guidesH1V1Allume, MARQUEUR_ETAPE_GUIDE } from "../shared/guides-h1-v1";
import { parseLlmJson } from "../shared/parse-llm-json";
import { escapeLlmInput, escapeSlugInput } from "../shared/prompt-input-escape";
import { regleTitreActuel } from "./consigne-passe";
import type { Generator, GeneratorBaseInput, GeneratorOutput } from "./types";
import { ECONOMIC_DATA_BY_SLUG } from "@/content/villes/economic-data";
import { injectBrandVoice } from "../brand/brand-voice";
import { avecConsignesLecteur } from "./consignes-lecteur";
import {
  REGLE_TITRES_PROMPT,
  consigneCorrectionTitres,
  decrireDefautsTitres,
} from "../shared/titre-unique";
import { consigneAngle } from "../brand/positionnement";
import { appliquerEchecsSections } from "./echecs-sections";
import { REGLE_CHIFFRES_SOURCES, sectionChiffresVerifies } from "../kb/chiffres-verifies";
import { pickInternalExpert, buildExpertQuote } from "../brand/expert-bank";
import { CONSIGNE_AVIS, CONSIGNE_FAQ_VALIDE, CONSIGNE_POINT_CLE } from "../brand/consigne-briques";
import { getGlossaryContext } from "../brand/glossary-context";
import { blocFichesGuide } from "./branchement-guide";
import { avecConsigneContenuUtile, consigneContenuUtile } from "../brand/consigne-contenu-utile";
import { injectInternalLinks } from "../links/internal-link-catalog";
import { injectExternalLinks } from "../links/external-links-injector";
import { getIntentPromptAddendum } from "../shared/intent-prompt-adapter";
import { extractMentionedCitiesFromText } from "@/lib/geo/extract-mentioned-cities";

const QUALITY_THRESHOLD = 60;

const SYSTEM_PROMPT_OUTLINE = injectBrandVoice(
  `Tu rédiges pour Axion-IA.com (article signé Williams Jullin ; aucun prénom de persona dans le texte).
Axion-IA.com transforme l'entreprise ; l'IA est le moyen. Doctrine v2.5 stricte :
- Exemples chiffrés présentés comme des simulations ; tarifs SSOT uniquement
- SIREN : [SIREN à compléter] · FR uniquement

Mission STEP 1 : tu produis UNIQUEMENT le PLAN (outline) d'un guide pilier
long-form 2000-5000 mots. PAS DE TEXTE COMPLET — juste les titres + briefs
courts (1-2 phrases par section).

Cible : 8-15 sections (idéalement 10-12). Chaque section couvre un sous-thème
distinct, avec progression logique débutant→intermédiaire→avancé.

- ${CONSIGNE_POINT_CLE}
- ${CONSIGNE_AVIS}
- ${CONSIGNE_FAQ_VALIDE}

${REGLE_TITRES_PROMPT}

Output STRICT JSON (zéro prose hors JSON) :
{
  "title": "string (H1 : voir la règle des titres ci-dessus)",
  "metaTitle": "string (voir la règle des titres ci-dessus)",
  "metaDescription": "string (OBLIGATOIREMENT 140 à 160 chars, jamais sous 140 : développe jusqu'à la fourchette)",
  "slug": "guide-...",
  "directAnswer": "string (OBLIGATOIREMENT 40 à 60 mots, jamais sous 40, AEO réponse directe)",
  "sections": [
    {"position": 1, "title": "string", "brief": "1-2 phrases résumé"}
  ],
  "tags": ["..."],
  "faq": [{"q": "...", "a": "..."}] (OBLIGATOIREMENT 6 à 8 questions-réponses, réponses de 40 à 60 mots),
  "keyTakeaway": "...",
  "expertTake": "..."
}`,
  "guide_pilier",
);

const SYSTEM_PROMPT_SECTION = injectBrandVoice(
  `Tu rédiges pour Axion-IA.com (article signé Williams Jullin ; aucun prénom de persona dans le texte).
Doctrine v2.5 stricte (FR).

Mission STEP 2 : tu rédiges UNE seule section d'un guide pilier (la section
demandée par l'utilisateur). Texte 250-450 mots, ton expert-accessible, sans
sur-promesses (pas de "garanti", "révolutionnaire", etc.).

Output STRICT HTML inline (pas de wrapper <section>, pas de <h2> — l'header
est ajouté par l'assembly). Format : 2-4 paragraphes <p>, optionnellement
1 liste <ul>/<ol> ou 1 mini-table HTML si pertinent. Pas de scripts.

Règles de structure du corps :
- Commence la section par une réponse autonome de 40 à 60 mots, en une phrase complète qui répond directement au titre de la section et reste citable hors contexte. Enveloppe-la dans <p data-aeo="answer">…</p>. Le reste du développement suit ensuite.
- ${REGLE_CHIFFRES_SOURCES}
- À la première occurrence d'un terme technique, encadre-le avec <dfn> ou <span class="glossary-term" title="définition courte">terme</span>.
- Quand c'est pertinent (1 à 2 max), utilise un encadré : <aside class="callout callout-warning"><p class="callout-label">Attention</p><p>…</p></aside>. Variantes de classe : callout-info, callout-note, callout-warning, callout-danger.`,
  "guide_pilier",
  "section",
);

interface OutlineSection {
  readonly position: number;
  readonly title: string;
  readonly brief: string;
}

interface ParsedOutline {
  readonly title: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly slug: string;
  readonly directAnswer: string;
  readonly sections: ReadonlyArray<OutlineSection>;
  readonly tags: ReadonlyArray<string>;
  readonly faq: ReadonlyArray<{ q: string; a: string }>;
  readonly keyTakeaway?: string;
  readonly expertTake?: string;
}

// Section en échec : corps vide (jamais de texte « indisponible » publié). Le journal
// ci-dessous et la pénalité de qualité (sectionFailures) envoient le guide en relecture.
const PLACEHOLDER_SECTION_HTML = "";

function clampSections(sections: ReadonlyArray<OutlineSection>): ReadonlyArray<OutlineSection> {
  // Hard cap 6-15 sections (§ 6.4 spec). Sous 6 = pas un guide pilier (trop
  // léger). Au-dessus 15 = coût tokens disproportionné + risque rate-limit.
  if (sections.length < 6) {
    throw new Error(`guide-pilier outline produced only ${sections.length} sections (min 6)`);
  }
  return sections.slice(0, 15);
}

export const guidePilierGenerator: Generator = {
  contentType: "guide_pilier",

  async generate(input: GeneratorBaseInput): Promise<GeneratorOutput> {
    // 1. KB retrieve — contexte partagé pour outline + sections
    const economicData = input.anchorVilleSlug
      ? ECONOMIC_DATA_BY_SLUG[input.anchorVilleSlug]
      : undefined;
    const sectorTagSlugs: ReadonlyArray<string> =
      input.kbSectorTagSlugs ?? economicData?.kbSectorTags ?? [];

    const kbChunks = await kbRetrieve({
      query: `guide pilier ${input.primaryKeyword ?? ""} ${input.anchorVilleSlug ?? ""}`,
      locale: "fr",
      k: 10,
      filters: {
        audiences: ["public"],
        types: ["industry_use_case", "case_study", "methodology", "doctrine"],
      },
      mode: "hybrid",
    });
    const kbContext = kbChunks
      .map((c) => `[${c.type}] ${c.title}\n${c.excerpt ?? ""}`)
      .join("\n\n");

    // Phase C RAG — Contexte économique local injecté dans le prompt LLM.
    // Données vérifiées issues de economic-data/<slug>.ts (ZÉRO INVENTION).
    let localEconomicContext = "";
    if (economicData && input.anchorVilleSlug) {
      const sectors = economicData.topSectorsNaf
        ?.slice(0, 3)
        .map((s) => s.label)
        .join(", ");
      const groups = economicData.grandsGroupesImplantes
        ?.slice(0, 4)
        .map((g) => g.nom)
        .join(", ");
      const poles = economicData.polesCompetitivite
        ?.slice(0, 2)
        .map((p) => p.nom)
        .join(", ");
      const tags = sectorTagSlugs.slice(0, 3).join(", ");
      localEconomicContext = `
## Contexte économique local — ${input.anchorVilleSlug} (données vérifiées)
${sectors ? `Secteurs dominants : ${sectors}.` : ""}
${groups ? `Grands groupes implantés : ${groups}.` : ""}
${poles ? `Pôles de compétitivité : ${poles}.` : ""}
${tags ? `Tags sectoriels Axion-IA : ${tags}.` : ""}
Consigne : ancrer le contenu sur ces réalités locales pour différencier de pages génériques.`;
    }

    const safeKeyword = escapeLlmInput(input.primaryKeyword ?? "IA en entreprise", {
      maxLen: 100,
    });
    const safeIntent = escapeLlmInput(input.targetSearchIntent, { maxLen: 30 });
    const safeAudience = escapeLlmInput(input.targetAudienceOrganisation ?? "entreprise_privee", {
      maxLen: 40,
    });
    const safeVille = input.anchorVilleSlug ? escapeSlugInput(input.anchorVilleSlug) : null;

    // Refonte templates 2026-06-22 — expert interne choisi DÉTERMINISTIQUEMENT
    // (nom/titre fixés depuis la banque ; le LLM ne rédige que le texte).
    const expert = pickInternalExpert({
      contentType: input.contentType,
      templateVariant: input.templateVariant,
      audienceSize: input.targetAudienceSize,
      topic: input.primaryKeyword ?? "IA en entreprise",
    });

    // Sprint External Links Database 2026-05-22 — 5 sources d'autorité (guide long-form).
    const externalLinksCtx = injectExternalLinks(input, { count: 5, minAuthority: 4 });

    // ─── STEP 1 : Outline ─────────────────────────────────────────────────
    const lastPromptHash = hashPrompt(
      avecConsignesLecteur(SYSTEM_PROMPT_OUTLINE) +
        getIntentPromptAddendum(input.targetSearchIntent) +
        (input.primaryKeyword ?? "IA en entreprise") +
        (input.anchorVilleSlug ?? ""),
    ); // P0-3 AI Act art. 50
    // F132 — `improvementFeedback` porte la consigne d'un relecteur ET des retours automatiques :
    // intitulé neutre. Le plan reçoit aussi la règle « garde le titre actuel ».
    const improvementSection = input.improvementFeedback
      ? `\n\n## Consigne de réécriture — axes à appliquer dans ce guide\n${input.improvementFeedback}${regleTitreActuel(input)}`
      : "";
    // Une section ne reçoit que la consigne, pas la règle de titre, et n'applique que la sienne.
    const improvementPourSection = input.improvementFeedback
      ? `\n\n## Consigne de réécriture — axes à appliquer dans ce guide\n${input.improvementFeedback}\nApplique seulement ce qui concerne CETTE section ; n'ajoute pas ici ce qui relève d'une autre section.`
      : "";

    const glossaryContext = getGlossaryContext(
      [input.primaryKeyword].filter((k): k is string => !!k),
    );

    const outlineUserPrompt = `Génère le PLAN d'un guide pilier Axion-IA.

Sujet principal : ${safeKeyword}
Audience : ${safeAudience}${safeVille ? ` (anchor ville : ${safeVille})` : ""}
Intent : ${safeIntent}

## Contexte Axion-IA — sources internes prioritaires
${kbContext}
${externalLinksCtx.markdownSection}${localEconomicContext}${improvementSection}
${glossaryContext ? `\n${glossaryContext}` : ""}
## Avis d'expert
${CONSIGNE_AVIS}
${consigneAngle(input.jobId)}
${sectionChiffresVerifies()}${consigneContenuUtile("plan")}${blocFichesGuide(input)}

Rappel : 8-15 sections, output JSON strict (cf. system prompt) incluant keyTakeaway, expertTake.`;

    const outlineResult = await routerGenerate({
      jobId: input.jobId,
      contentType: "guide_pilier",
      role: "text",
      blogClaudeRole: "ecriture",
      systemPrompt: avecConsignesLecteur(
        avecConsigneContenuUtile(
          SYSTEM_PROMPT_OUTLINE + getIntentPromptAddendum(input.targetSearchIntent),
          "plan",
        ),
      ),
      userPrompt: outlineUserPrompt,
      maxTokens: maxTokensChemin("guide_pilier", 2048, 6_000),
      temperature: 0.6,
      responseFormatJson: true,
    });

    let outline: ParsedOutline;
    try {
      // Parse tolérant (retire les fences ```json … ``` que le LLM ajoute parfois).
      outline = parseLlmJson<ParsedOutline>(outlineResult.output);
    } catch (err) {
      throw new Error(`guide-pilier STEP 1 outline parse failed: ${String(err)}`);
    }

    // Règle de titre unique : une seule passe de correction du plan si le H1 ou le metaTitle a un
    // défaut. Jamais d'exception ni de coupe : si la passe échoue, le plan d'origine part tel quel
    // et la porte qualité (B11) le retient avec un motif lisible.
    const defautsTitres = decrireDefautsTitres(outline, {
      motCle: input.primaryKeyword,
      h1Impose: false,
    });
    let correctionTokens = 0;
    let correctionCost = 0;
    if (defautsTitres.length > 0) {
      try {
        const correction = await routerGenerate({
          jobId: input.jobId,
          contentType: "guide_pilier",
          role: "text",
          blogClaudeRole: "ecriture",
          systemPrompt: avecConsignesLecteur(
            avecConsigneContenuUtile(
              SYSTEM_PROMPT_OUTLINE + getIntentPromptAddendum(input.targetSearchIntent),
              "plan",
            ),
          ),
          userPrompt: `${outlineUserPrompt}${consigneCorrectionTitres(defautsTitres)}`,
          maxTokens: maxTokensChemin("guide_pilier", 2048, 6_000),
          temperature: 0.4,
          responseFormatJson: true,
        });
        correctionTokens = correction.tokensInput + correction.tokensOutput;
        correctionCost = correction.costUsd;
        const corrige = parseLlmJson<ParsedOutline>(correction.output);
        if (
          (corrige.sections ?? []).length > 0 &&
          decrireDefautsTitres(corrige, { motCle: input.primaryKeyword }).length <
            defautsTitres.length
        ) {
          outline = corrige;
        }
      } catch {
        // Plan d'origine conservé.
      }
    }

    const sections = clampSections(outline.sections ?? []);

    // ─── STEP 2 : Per-section LLM calls (séquentiel V1) ──────────────────
    let cumulativeTokens =
      outlineResult.tokensInput + outlineResult.tokensOutput + correctionTokens;
    let cumulativeCost = outlineResult.costUsd + correctionCost;
    let sectionFailures = 0;
    const sectionBodies: string[] = [];

    for (const section of sections) {
      const safeTitle = escapeLlmInput(section.title, { maxLen: 200 });
      const safeBrief = escapeLlmInput(section.brief, { maxLen: 400 });
      const sectionUserPrompt = `Rédige UNE section du guide pilier "${escapeLlmInput(outline.title, { maxLen: 200 })}".

Titre de la section : ${safeTitle}
Brief : ${safeBrief}
Position : ${section.position}/${sections.length}

## Contexte Axion-IA partagé
${kbContext}
${externalLinksCtx.markdownSection}${improvementPourSection}
Rappel : 250-450 mots, HTML inline (pas de <h2>, pas de wrapper <section>).
Pas de sur-promesses ("garanti", "révolutionnaire" interdits).

${consigneContenuUtile("section")}`;

      try {
        const sectionResult = await routerGenerate({
          jobId: input.jobId,
          contentType: "guide_pilier",
          role: "text",
          blogClaudeRole: "ecriture",
          systemPrompt: avecConsignesLecteur(
            avecConsigneContenuUtile(SYSTEM_PROMPT_SECTION, "section"),
          ),
          userPrompt: sectionUserPrompt,
          maxTokens: maxTokensChemin("guide_pilier", 900, 2_300),
          temperature: 0.7,
        });
        cumulativeTokens += sectionResult.tokensInput + sectionResult.tokensOutput;
        cumulativeCost += sectionResult.costUsd;
        sectionBodies.push(sanitizeContentGenHtmlSansH1(sectionResult.output));
      } catch (err) {
        // Soft-fail : on garde les sections déjà générées + placeholder pour
        // celle qui a fail. Le job sera basculé en review queue (qualityScore
        // pénalisé) pour décision Will (re-gen partielle ou accepter).
        console.warn(
          `[guide-pilier] section ${section.position} "${section.title}" failed:`,
          err instanceof Error ? err.message : String(err),
        );
        sectionFailures += 1;
        sectionBodies.push(PLACEHOLDER_SECTION_HTML);
      }
    }

    // ─── Assembly ────────────────────────────────────────────────────────
    // Un <h2> « Étape N : Title » par section. parseStepsFromBody ne reconnaît pas cette forme HTML ;
    // le marqueur (interrupteur allumé) désigne les étapes sans changer l'affichage.
    const marqueur = guidesH1V1Allume() ? ` ${MARQUEUR_ETAPE_GUIDE}` : "";
    const assembledBody = sections
      .map((s, idx) => {
        const html = sectionBodies[idx] ?? PLACEHOLDER_SECTION_HTML;
        return `<h2 id="etape-${s.position}"${marqueur}>Étape ${s.position} : ${s.title}</h2>\n${html}`;
      })
      .join("\n\n");

    // P1-12 — Liens internes contextuels injectés après assembly des sections.
    const enrichedBody = appendSourcesSection(
      injectInternalLinks(assembledBody, input.primaryKeyword ?? safeKeyword),
      externalLinksCtx.links,
    );

    const bodyText = enrichedBody
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
    const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));
    const mentionedCities = extractMentionedCitiesFromText(bodyText, { maxCities: 20 });

    // ─── Quality checks (sur enrichedBody avec liens injectés) ──────────────────────────────────────────────────
    const internalLinkCount =
      (enrichedBody.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length +
      (enrichedBody.match(/\[.*?\]\(\/[^)]+\)/g) ?? []).length;
    const citationCount = (enrichedBody.match(/<a\b[^>]*href="https?:\/\//gi) ?? []).length;
    const readability = computeReadabilityFr(bodyText);
    const doctrine = await checkDoctrine(bodyText);
    const seo = computeSeoScore({
      title: outline.title,
      metaDescription: outline.metaDescription,
      bodyHtml: enrichedBody,
      bodyText,
      directAnswer: outline.directAnswer,
      faqCount: outline.faq?.length ?? 0,
      internalLinkCount,
      citationCount,
      ...(input.primaryKeyword ? { primaryKeyword: input.primaryKeyword } : {}),
      searchIntent: input.targetSearchIntent,
      ...articlePageSeoDefaults(outline.slug ?? "", "guide_pilier"),
    });

    let qualityScore = qualityFromScores(seo.score, readability.score, doctrine.passed);
    // Pénalité section failures (chaque placeholder pénalise -10 pts max -50)
    const apresEchecs = appliquerEchecsSections(qualityScore, sectionFailures, QUALITY_THRESHOLD);
    qualityScore = apresEchecs.qualityScore;

    const expertQuote = buildExpertQuote(expert, outline.expertTake);

    return {
      title: outline.title,
      metaTitle: outline.metaTitle,
      metaDescription: outline.metaDescription,
      slug: outline.slug,
      directAnswer: outline.directAnswer,
      bodyHtml: enrichedBody,
      bodyText,
      kbEntryIds: kbChunks.map((c) => c.entryId),
      faq: (outline.faq ?? []).map((q) => ({ question: q.q, answer: q.a })),
      // faqJson conserve l'outline original pour audit trail + future re-gen
      // partielle d'une section donnée (V2 : admin /content-gen/jobs/[id] aurait
      // un bouton "re-gen section N" qui lit cet outline).
      faqJson: {
        outline: sections,
        sectionFailures,
        faq: outline.faq ?? [],
      },
      tags: outline.tags ?? [],
      // Refonte templates 2026-06-22 — point clé + avis d'expert interne. Le
      // nom/titre sont fixés par la banque (jamais le LLM) ; buildExpertQuote
      // renvoie undefined si le texte est vide → bloc non rendu.
      ...(outline.keyTakeaway?.trim() ? { keyTakeaway: outline.keyTakeaway.trim() } : {}),
      ...(expertQuote ? { expertQuote } : {}),
      indexationTier:
        !apresEchecs.forcerRelecture &&
        doctrine.passed &&
        qualityScore >= QUALITY_THRESHOLD &&
        qualityScore >= 70
          ? "tier_2_noindex_follow"
          : "tier_3_noindex_nofollow",
      qualityScore,
      seoScore: seo.score,
      readabilityScore: readability.score,
      wordCount,
      readingTimeMinutes,
      totalTokens: cumulativeTokens,
      totalCostUsd: cumulativeCost,
      citations: outlineResult.citations ?? [],
      promptHash: lastPromptHash,
      selectedExternalLinkIds: externalLinksCtx.ids,
      mentionedCities,
    };
  },
};
