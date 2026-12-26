/**
 * Generator — blog from RSS NewsArticle (Sprint 2 + 5 + Phase A BUG-5).
 *
 * Pipeline (Phase A BUG-5 2026-05-21 + Sprint Correctif P0 V-06 2026-05-22) :
 * 1. KB retrieve top 8 chunks hybride (contexte interne Axion-IA)
 * 2. LLM génération article d'actualité (OpenAI → Anthropic fallback)
 *    - Ton : actualité réactive, pas conseil opérationnel pur
 *    - L'article RÉ-ÉCRIT l'info dans le prisme Axion-IA sans citer la source RSS
 *      dans le body visible (directive Will : "ne pas dire la source").
 *    - La traçabilité source reste préservée côté machine via NewsArticle
 *      JSON-LD `isBasedOn` (AI Act art. 50 + GEO/AEO providers).
 * 3. Quality loop (2 passes max, budget $0.10)
 *    - Anti-plagiat RSS source : `checkRssSimilarity(body, rssItemSummary, 0.10)`
 *      bloque toute régurgitation directe du résumé (V-06 P0b).
 * 4. Checks finaux (readability + SEO + doctrine + soft-404)
 * 5. Return GeneratorOutput avec indexationTier=tier_1_indexable si qualité OK
 *    (révisé 2026-07-01 : la modération est portée par le toggle policies.
 *    newsAutoPublish côté worker, plus par un plafond de tier ici)
 *
 * Différences vs blog-from-keywords :
 * - Input enrichi avec métadonnées RSS (titre item, résumé, source)
 * - SYSTEM_PROMPT dédié actualité, sans citation visible
 * - indexationTier : tier_1 si qualité ≥ 55 & anti-plagiat OK, tier_3 sinon
 *   (modération éventuelle via toggle policies.newsAutoPublish, pas via le tier)
 * - budget plus court ($0.10) — article plus court attendu (500-800 mots)
 *
 * Sprint 5 — wire NewsArticle JSON-LD : la factory `buildNewsArticleJsonLd`
 * (src/lib/seo-content-gen-factories.ts) est appelée par le worker de
 * publication via le helper exporté `enrichOutputWithNewsArticleJsonLd`.
 */

import { REGLE_TITRES_PROMPT, decrireDefautsTitres, verifierH1 } from "../shared/titre-unique";
import { taillePourPrompt } from "@/server/content-gen/brand/positionnement";
import {
  buildNewsArticleJsonLd,
  type NewsArticleJsonLdInput,
} from "@/lib/seo-content-gen-factories";
import { generate as routerGenerate } from "../providers/provider-router";
import { interrupteurBlogClaude } from "../providers/blog-claude";
import { MAX_TOKENS_RSS_CLAUDE } from "../providers/blog-claude-budgets";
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
import { checkRssSimilarity } from "../quality/plagiarism";
import { sanitizeContentGenHtmlSansH1 } from "../shared/html-sanitizer";
import { parseLlmJson } from "../shared/parse-llm-json";
import { generateAvecRelance } from "../shared/relance-sortie";
import {
  CONSIGNE_APPORTS_ACTUALITE,
  bilanApports,
  garantirReponseSousH1,
  normaliserMetaTitreActualite,
  porteQualiteActive,
  retirerMarkdownTitre,
  retirerResidusMarkdownCorps,
} from "./blog-from-rss-porte";
import { escapeLlmInput } from "../shared/prompt-input-escape";
import { logStep } from "../shared/generation-log";
import { CONSIGNE_DONNEES, encadrerDonnees } from "../textes-lus/encadrement";
import { consigneDePasse, regleTitreActuel } from "./consigne-passe";
import type { Generator, GeneratorBaseInput, GeneratorOutput } from "./types";
import { getBrandVoiceForContentType } from "../brand/brand-voice";
import { consigneLisibiliteV2 } from "../brand/consigne-lisibilite";
import { avecConsigneConviction } from "../brand/guide-conviction";
import { consigneAngle } from "../brand/positionnement";
import { consigneJourneeIA } from "../knowledge/journee-ia-fiche";
import { REGLE_CHIFFRES_SOURCES, sectionChiffresVerifies } from "../kb/chiffres-verifies";
import { pickInternalExpert, buildExpertQuote } from "../brand/expert-bank";
import { CONSIGNE_AVIS, CONSIGNE_FAQ_VALIDE, CONSIGNE_POINT_CLE } from "../brand/consigne-briques";
import { getGlossaryContext } from "../brand/glossary-context";
import {
  blocContenuUtileGuide,
  blocFichesGuide,
  blocNeutraliteActualite,
} from "./branchement-guide";
import { injectInternalLinks } from "../links/internal-link-catalog";
import { injectExternalLinks } from "../links/external-links-injector";
import { getIntentPromptAddendum } from "../shared/intent-prompt-adapter";
import { applySystemPromptOverride } from "@/server/content-gen/template-resolver";
import { extractMentionedCitiesFromText } from "@/lib/geo/extract-mentioned-cities";
import { ajusterMetaDescription } from "./ajuster-meta-description";

const QUALITY_THRESHOLD = 55;
const MAX_QUALITY_ITERATIONS = 2;
const BUDGET_CAP_USD = 0.1;

/** Les deux H2 fixes de toute actualité (R1). Leur absence passe par la boucle qualité. */
/**
 * metaTitle d'une actualité, jamais coupé : le titre normalisé, ou à défaut celui du modèle sans
 * Markdown, tel quel (B11 le retient avec un motif lisible).
 */
function metaTitreActualite(metaTitle: string | undefined, title: string | undefined): string {
  const r = normaliserMetaTitreActualite(metaTitle ?? "", title ?? "");
  return r.metaTitle ?? retirerMarkdownTitre(metaTitle ?? "");
}

/** Date ISO → « 5 mars 2026 » (UTC). Vide si absente ou illisible. */
export function formaterDateFr(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export const H2_CE_QUE_CA_CHANGE = "Ce que ça change pour vous";
export const H2_NOTRE_RECOMMANDATION = "Notre recommandation";
/** Titre du court paragraphe neutre qui clôt l'actualité (F151) : ni vente, ni contact. */
export const H2_CE_QUE_CA_CHANGE_ORGANISATION = "Ce que ça change pour votre organisation";

function normaliserIntitule(t: string): string {
  return t
    .replace(/<[^>]+>/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Vrai si le nom de la source RSS apparaît dans le texte (attendu : l'actualité nomme sa source ; l'absence est une note de forme). */
export function sourceNommeeDansTexte(
  bodyText: string,
  rssSourceName: string | null | undefined,
): boolean {
  const nom = (rssSourceName ?? "").trim();
  return nom !== "" && bodyText.toLowerCase().includes(nom.toLowerCase());
}

/** Intitulés H2 obligatoires absents du corps (liste vide = conforme). Pure, sans appel IA. */
export function h2ObligatoiresManquants(bodyHtml: string): string[] {
  const presents = new Set(
    Array.from((bodyHtml ?? "").matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi), (m) =>
      normaliserIntitule(m[1] ?? ""),
    ),
  );
  return [H2_CE_QUE_CA_CHANGE, H2_NOTRE_RECOMMANDATION].filter((h) => {
    // « cela » et « ça » sont tous deux acceptés (la consigne de lisibilité dit « cela »).
    const variantes = [h, h.replace("ça", "cela")];
    return !variantes.some((v) => presents.has(normaliserIntitule(v)));
  });
}

export const SYSTEM_PROMPT_BASE = `Tu es un journaliste expert en IA produisant un article d'actualité en français optimisé SEO/AEO 2026.
Règles absolues :
- Introduction : commence par l'information elle-même, pas par "Chez Axion-IA" — l'intro est centrée sur l'actu.
- Style journalistique : réactif, factuel, contextuel. Explique l'info, donne le contexte marché, puis impact concret pour les TPE et les PME françaises, ou pour une association ou une collectivité quand le sujet s'y prête. Tu n'écris pas pour les ETI ni pour les grands groupes : ne les cite pas comme lecteurs, et n'écris jamais qu'on ne s'en occupe pas. Un grand groupe peut être nommé seulement s'il est l'acteur de l'information.
- Les 60 premiers mots disent : qui (l'acteur, nom complet), quoi (le fait), quand (la date exacte, jour mois année, fournie dans le bloc source), et d'où vient l'information (nom de la source, avec un lien <a href> vers la page d'origine). Une seule mention de la source suffit. Si la source donne un chiffre, reprends-le tel quel avec son unité, dans la même phrase que la source. Puis une phrase : la conséquence concrète pour une organisation française. Tu ne recopies aucune phrase de la source.
- Ré-écriture TOTALE obligatoire (garde-fou anti-régurgitation Jaccard 5-gram BLOQUANT à 0.10 — échec = article NON indexé) : n'emprunte AUCUNE tournure du résumé source. Change l'ANGLE (pars de l'impact opérationnel pour les entreprises françaises, jamais du fil chronologique de la source), l'ORDRE des idées, le vocabulaire et la structure de phrases. Aucune séquence de 5 mots consécutifs ne doit être identique à la source. Traite le résumé comme une matière première factuelle à ré-analyser, jamais comme un texte à paraphraser.
- Public : un dirigeant d'entreprise, pressé, qui veut savoir quoi faire. Pas de jargon sans explication.
- Le lecteur est un patron de petite entreprise qui n'est PAS informaticien. Écris comme pour lui expliquer de vive voix.
- Au plus 3 termes techniques dans tout l'article, chacun expliqué en mots de tous les jours à sa première apparition (une comparaison concrète est bienvenue).
- Interdit : les détails de mise en œuvre pour développeurs (noms d'API, de SDK, d'endpoints, profils d'inférence, régions cloud, architecture ou poids du modèle, nombre de paramètres, commandes). À la place : ce que l'entreprise peut en faire et qui, chez elle, devrait regarder le sujet (le prestataire informatique, par exemple).
- Un même mot technique (ex. « agent ») ne revient pas plus de 3 fois ; varie avec des mots simples (« assistant qui agit seul »).
- Les noms de produits pour développeurs ne vont ni dans le titre ni dans le chapeau.
- Structure : 3 à 6 sous-titres <h2>, article scannable, aucun <h2> vide. DEUX <h2> sont obligatoires, avec exactement ces intitulés et dans cet ordre, en fin d'article : « ${H2_CE_QUE_CA_CHANGE} » (l'effet concret sur une petite entreprise), puis « ${H2_NOTRE_RECOMMANDATION} » (notre avis, net : ce qu'il faut faire, ou ne pas faire, et dans quel ordre). Le TOUT DERNIER <h2> de l'article est « ${H2_CE_QUE_CA_CHANGE_ORGANISATION} » (voir la consigne de fin) : l'ordre des trois <h2> de fin est donc, sans exception, « ${H2_CE_QUE_CA_CHANGE} », « ${H2_NOTRE_RECOMMANDATION} », « ${H2_CE_QUE_CA_CHANGE_ORGANISATION} ».
- Fin d'article : termine par un court paragraphe (3 à 4 phrases) sous un dernier <h2> titré « ${H2_CE_QUE_CA_CHANGE_ORGANISATION} ». Il est concret et neutre : une conséquence pratique pour une organisation, une question à se poser. Aucune vente, aucun nom d'entreprise, aucune adresse e-mail, aucun lien de contact, aucun appel à nous écrire.
- Le keyword principal DOIT apparaître textuellement dans le H1.
- Aucun délai chiffré inventé (seul un chiffre de la source se reprend, tel quel) ; aucun prix en dur.
- Longueur : 350 à 600 mots. Si la source est courte, reste court : n'ajoute aucun développement général pour atteindre une longueur. N'INVENTE JAMAIS de faits.
- FAQ : 5 questions, formulées comme on les pose à une IA, dont une sur la date d'effet et une sur qui est concerné. Réponses de 40 à 60 mots, la 1ère phrase répond seule (autonome, citable).
- Langage simple, sans jargon technique : écris pour un dirigeant non informaticien.
- Sous CHAQUE <h2>, commence la section par une réponse autonome de 40 à 60 mots, en une phrase complète qui répond directement au titre de la section et reste citable hors contexte. Enveloppe-la dans <p data-aeo="answer">…</p>. Le reste du développement suit ensuite.
- ${REGLE_CHIFFRES_SOURCES}
- À la première occurrence d'un terme technique, encadre-le avec <dfn> ou <span class="glossary-term" title="définition courte">terme</span>.
- Quand c'est pertinent (1 à 2 max), utilise un encadré : <aside class="callout callout-warning"><p class="callout-label">Attention</p><p>…</p></aside>. Variantes de classe : callout-info, callout-note, callout-warning, callout-danger.
${REGLE_TITRES_PROMPT}
- "metaDescription": "OBLIGATOIREMENT 140 à 160 caractères (compte les espaces), phrase complète avec bénéfice clair + keyword naturel. NE JAMAIS sous 140 caractères : développe jusqu'à la fourchette. NE PAS dépasser 160."
- "directAnswer": "OBLIGATOIREMENT 40 à 60 mots (ni moins, ni plus), réponse directe autonome citable seule par une IA. NE JAMAIS sous 40 mots."
- INTERDIT (marketing-hype, doctrine §21 — chaque mot fait baisser la note qualité ; « garanti » et « sans risque » promettant un résultat bloquent la publication) : « unique », « meilleur », « la meilleure », « leader », « n°1 », « révolutionnaire », « exceptionnel », « incroyable », « incontournable », « garanti », « sans risque », « instantané ». Reste factuel et sobre.
- ${CONSIGNE_POINT_CLE}
- ${CONSIGNE_AVIS}
- ${CONSIGNE_FAQ_VALIDE}
- Output JSON strict : { title, metaTitle, metaDescription, slug, directAnswer, bodyHtml, faq:[{q,a}], tags, keyTakeaway, expertTake }

${getBrandVoiceForContentType("blog_from_rss")}`;

/** Prompt système complet : base + lisibilité V2 + guide de conviction (idempotent, no-op éteint). */
export function composerSystemPromptBlogFromRss(
  env: Record<string, string | undefined> = process.env,
): string {
  return avecConsigneConviction(
    `${SYSTEM_PROMPT_BASE}${consigneLisibiliteV2("blog_from_rss", env)}`,
    env,
  );
}

const SYSTEM_PROMPT = composerSystemPromptBlogFromRss();

/** Le lien du flux est un texte libre : seul un lien http(s) lisible entre dans le prompt. */
function lienHttp(lien: string | undefined): string | null {
  if (!lien) return null;
  try {
    const url = new URL(lien);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Taille du lectorat écrite dans la consigne d'une actualité. Une régénération
 * recopie la taille de l'ancienne fiche : seules TPE et PME sont gardées, toute
 * autre valeur (ETI, grande entreprise, inconnue, absente) devient « entreprise ».
 */
export function tailleLectoratActualite(taille: string | undefined): string {
  return taille === "TPE" || taille === "PME" ? taille : "entreprise";
}

export const blogFromRssGenerator: Generator = {
  contentType: "blog_from_rss",

  async generate(input: GeneratorBaseInput): Promise<GeneratorOutput> {
    // Le topic = rssItemTitle si disponible, sinon primaryKeyword, sinon "actualité IA"
    const topic =
      input.rssItemTitle ?? input.primaryKeyword ?? "actualité intelligence artificielle";
    const safeTopic = escapeLlmInput(topic, { maxLen: 140 });
    const safeIntent = escapeLlmInput(input.targetSearchIntent, { maxLen: 30 });
    const safeAudienceSize = escapeLlmInput(
      tailleLectoratActualite(taillePourPrompt(input.targetAudienceSize, "entreprise")),
      { maxLen: 30 },
    );
    const sectorTagSlugs = input.kbSectorTagSlugs ?? [];

    // Refonte templates 2026-06-22 — expert interne choisi DÉTERMINISTIQUEMENT
    // (nom/titre fixés depuis la banque ; le LLM ne rédige que le texte).
    const expert = pickInternalExpert({
      contentType: input.contentType,
      templateVariant: input.templateVariant,
      audienceSize: input.targetAudienceSize,
      topic,
    });

    // 1. KB retrieve — hybride FTS centré sur le topic RSS + contexte Axion-IA
    const kbChunks = await kbRetrieve({
      query: `Axion-IA ${safeTopic} ${sectorTagSlugs.join(" ")}`,
      locale: "fr",
      k: 6,
      filters: {
        audiences: ["public"],
        types: ["industry_use_case", "case_study", "methodology"],
      },
      ...(sectorTagSlugs.length > 0 ? { sectorTagSlugs } : {}),
      mode: "hybrid",
    });

    const kbContext = kbChunks
      .map((c) => `[${c.type}] ${c.title}\n${c.excerpt ?? ""}`)
      .join("\n\n");

    // Sprint External Links Database 2026-05-22 — 4 sources d'autorité injectées.
    const externalLinksCtx = injectExternalLinks(input, { count: 4, minAuthority: 4 });

    // Bloc actualité source RSS : le nom de la source, sa date et son lien sont fournis pour être
    // NOMMÉS et LIÉS dans le texte (GEO-C). Nommer n'est pas copier : le garde-fou Jaccard reste.
    const datePublicationFr = formaterDateFr(input.rssItemPublishedAt);
    const lienSource = lienHttp(input.rssItemLink);
    const rssSection =
      input.rssSourceName || input.rssItemSummary
        ? [
            `## Actualité à RÉ-ÉCRIRE (bloc source)`,
            input.rssSourceName
              ? `Source (à nommer une fois) : ${escapeLlmInput(input.rssSourceName, { maxLen: 80 })}`
              : "",
            datePublicationFr ? `Date de publication de la source : ${datePublicationFr}` : "",
            lienSource
              ? `URL de la page d'origine (à lier avec <a href>) :\n${encadrerDonnees("lien RSS", lienSource)}`
              : "",
            input.rssItemSummary
              ? `\nContenu source brut (à reformuler TOTALEMENT, jamais recopier une phrase ; sert aussi à caler la longueur) :\n${encadrerDonnees("actualité RSS", escapeLlmInput(input.rssItemSummary, { maxLen: 3000 }))}`
              : "",
          ]
            .filter(Boolean)
            .join("\n")
        : "";

    // 2. Quality loop
    let iteration = 0;
    let accumulatedCostUsd = 0;
    // Lot CG-L23 : dernière sortie restée coupée après relances → relecture humaine.
    let sortieTronquee = false;
    let lastOutput = "";
    type BlogFromRssParsed = {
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
    let parsed: BlogFromRssParsed | null = null;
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

      // Drapeau éteint : le générateur reste ce qu'il était (aucune consigne, aucune retouche, aucune exigence d'apports).
      const consignePorte = porteQualiteActive()
        ? `\n${CONSIGNE_APPORTS_ACTUALITE}\nLe corps commence par un paragraphe <p> de 25 à 50 mots qui répond directement au titre (jamais une accroche de 2 ou 3 mots). Aucun Markdown (\`**\`, \`#\`) : uniquement du HTML.`
        : "";
      // Un titre venu du flux est une donnée lue à l'extérieur : encadré comme le contenu.
      const sujetPrompt = input.rssItemTitle
        ? `donné par le titre de la source :\n${encadrerDonnees("titre RSS", safeTopic)}`
        : `: "${safeTopic}".`;
      const userPrompt = `Génère un article d'actualité Axion-IA sur le sujet ${sujetPrompt}
Intent : ${safeIntent}.
Audience cible : ${safeAudienceSize}.
${rssSection ? `\n${rssSection}\n` : ""}
## Contexte Axion-IA — sources internes (à citer comme expertise) — sans nommer l'entreprise en fin d'article
${kbContext}
${externalLinksCtx.markdownSection}${feedbackSection}
${glossaryContext ? `\n${glossaryContext}` : ""}
Pour le paragraphe final sur l'impact uniquement, ${consigneAngle(input.jobId)}
L'introduction reste centrée sur l'information elle-même.
${consigneJourneeIA(topic, input.primaryKeyword, ...(input.secondaryKeywords ?? []), input.rssItemTitle, input.rssItemSummary)}
${sectionChiffresVerifies()}${blocNeutraliteActualite()}${blocFichesGuide(input)}${blocContenuUtileGuide("questions")}${consignePorte}
## Avis d'expert
${CONSIGNE_AVIS}
## Output attendu (JSON)
{ title, metaTitle, metaDescription, slug, directAnswer, bodyHtml, faq:[{q,a}×5], tags, keyTakeaway, expertTake }`;

      const systemeSansDonnees = applySystemPromptOverride(
        SYSTEM_PROMPT,
        input.templateOverride,
        "blog_from_rss",
      );
      const effectiveSystem = `${systemeSansDonnees}\n\n${CONSIGNE_DONNEES}`;
      lastPromptHash = hashPrompt(
        effectiveSystem + getIntentPromptAddendum(input.targetSearchIntent) + userPrompt,
      );

      const llmResult = await generateAvecRelance(
        routerGenerate,
        {
          jobId: input.jobId,
          contentType: "blog_from_rss",
          role: "text",
          blogClaudeRole: "ecriture",
          systemPrompt: effectiveSystem + getIntentPromptAddendum(input.targetSearchIntent),
          userPrompt,
          // 5 questions de FAQ : un budget trop court tronque le JSON.
          maxTokens:
            input.templateOverride?.maxTokens ??
            (interrupteurBlogClaude() ? MAX_TOKENS_RSS_CLAUDE : 4096),
          temperature: input.templateOverride?.temperature ?? (iteration === 0 ? 0.7 : 0.5),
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
        parsed = parseLlmJson<BlogFromRssParsed>(lastOutput);
        sortieTronquee = llmResult.tronque === true;
      } catch {
        prevFeedback =
          "La réponse précédente n'était pas du JSON valide. Retourne UNIQUEMENT un objet JSON valide, sans balise markdown.";
        if (accumulatedCostUsd >= BUDGET_CAP_USD) break;
        continue;
      }

      if (!parsed) continue;

      // Porte qualité à la source : metaTitle 40-49 sans Markdown, réponse directe en texte brut,
      // aucun résidu Markdown dans le corps. Le contrôle metaTitle ci-dessous juge la valeur normalisée.
      if (porteQualiteActive()) {
        parsed = {
          ...parsed,
          metaTitle: metaTitreActualite(parsed.metaTitle, parsed.title),
          directAnswer: retirerMarkdownTitre(parsed.directAnswer ?? ""),
          bodyHtml: retirerResidusMarkdownCorps(parsed.bodyHtml ?? ""),
        };
      }

      // P1-2 — Gate keyword dans H1 (articles actualité : topic = rssItemTitle ?? primaryKeyword).
      if (input.primaryKeyword) {
        const kw = input.primaryKeyword.toLowerCase();
        const h1Match = /<h1[^>]*>(.*?)<\/h1>/i.exec(parsed.bodyHtml ?? "");
        const h1Text = (h1Match?.[1] ?? "").replace(/<[^>]+>/g, "").toLowerCase();
        if (!h1Text.includes(kw)) {
          prevFeedback = `H1 "${h1Match?.[1] ?? "(absent)"}" ne contient pas le keyword "${input.primaryKeyword}". Le keyword DOIT apparaître textuellement dans le H1.`;
          if (accumulatedCostUsd >= BUDGET_CAP_USD || iteration >= MAX_QUALITY_ITERATIONS) break;
          continue;
        }
      }

      // Gate metaTitle LENIENT — uniquement si un keyword principal existe (les
      // articles RSS n'ont pas toujours de primaryKeyword garanti). Un metaTitle
      // vide ou sans le keyword = snippet SERP faible (cf. v7-phase8-shared.ts).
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

      const bodyText = (parsed.bodyHtml ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
      const _bh = parsed.bodyHtml ?? "";
      const internalLinkCount =
        (_bh.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length +
        (_bh.match(/\[.*?\]\(\/[^)]+\)/g) ?? []).length;
      const readability = computeReadabilityFr(bodyText);
      const seo = computeSeoScore({
        title: parsed.title ?? "",
        metaDescription: ajusterMetaDescription(parsed.metaDescription ?? ""),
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
        // Citations d'autorité posées déterministe post-loop via appendSourcesSection
        // (INSEE/DARES/BPI/EU AI Act…). Le compte DOIT être crédité au scorer, sinon
        // scoreCitations=0/6 alors que les liens SERONT bien dans le body final
        // (bug SEO 2026-07-03 : −6 pts + intentAligned KO à tort). Crédite dès la
        // boucle car ces liens sont garantis (injectExternalLinks déterministe).
        citationCount: externalLinksCtx.links.length,
        primaryKeyword: topic,
        searchIntent: input.targetSearchIntent,
        ...articlePageSeoDefaults(parsed.slug ?? "", "blog_from_rss"),
      });

      const doctrine = await checkDoctrine(bodyText, { actualite: true });
      const qualityScore = qualityFromScores(seo.score, readability.score, doctrine.passed);

      // V-06 P0b — gate Jaccard 0.10 vs résumé source RSS. Doit passer AVANT
      // d'accepter l'output, sinon un article "qualité OK" pourrait régurgiter
      // la source. Si la similarité dépasse, on force une nouvelle itération.
      const rssSim = input.rssItemSummary
        ? checkRssSimilarity(bodyText, input.rssItemSummary, 0.1)
        : { similarity: 0, threshold: 0.1, passed: true };

      const h2Manquants = h2ObligatoiresManquants(parsed.bodyHtml ?? "");

      // B07 à la source : deux apports détectables (dont un chiffre sourcé ou un angle français).
      // Drapeau éteint : exigence d'apports non posée (conforme d'office).
      const apports = porteQualiteActive()
        ? bilanApports(parsed.bodyHtml ?? "")
        : { types: [] as ReadonlyArray<"A" | "B" | "C">, conforme: true };

      if (
        qualityScore >= QUALITY_THRESHOLD &&
        rssSim.passed &&
        h2Manquants.length === 0 &&
        apports.conforme
      ) {
        await logStep(
          input.jobId,
          "quality_loop_pass",
          `Pass ${iteration} — score ${qualityScore}/100, mots ${wordCount}, RSS sim ${rssSim.similarity.toFixed(3)}, cost $${accumulatedCostUsd.toFixed(4)}`,
          {
            qualityScore,
            seoScore: seo.score,
            readabilityScore: readability.score,
            wordCount,
            rssSimilarity: rssSim.similarity,
          },
        );
        break;
      }

      if (accumulatedCostUsd >= BUDGET_CAP_USD) {
        await logStep(
          input.jobId,
          "quality_loop_budget_cap_reached",
          `Budget cap $${BUDGET_CAP_USD} atteint après ${iteration} passes — score ${qualityScore}/100`,
          { qualityScore, accumulatedCostUsd, iteration },
        );
        break;
      }

      if (iteration >= MAX_QUALITY_ITERATIONS) break;

      const issues: string[] = [];
      if (seo.score < 55) issues.push("FAQ manquante + directAnswer trop court");
      if (readability.score < 55) issues.push("phrases trop longues + sous-titres H2 insuffisants");
      if (!doctrine.passed) {
        const violations = doctrine.blockingViolations.map((v) => v.pattern).join(", ");
        issues.push(`violations doctrine : ${violations}`);
      }
      if (h2Manquants.length > 0) {
        issues.push(
          `sous-titres <h2> obligatoires absents : ${h2Manquants.map((h) => `« ${h} »`).join(", ")} (intitulés exacts, en fin d'article)`,
        );
      }
      if (!apports.conforme) {
        issues.push(
          `apports originaux insuffisants (détectés : ${apports.types.join(", ") || "aucun"}) : il faut un « Exemple type : » avec l'effectif ET un paragraphe d'au moins 30 mots qui cite AI Act / droit du travail / CSE / code du travail`,
        );
      }
      if (wordCount < 250) issues.push(`contenu trop court (${wordCount} mots, minimum 250)`);
      // Longueur titre/meta hors cible = points SEO perdus (scoreTitle,
      // scoreMetaDescription 140-160). Feedback pour correction à l'itération suivante.
      if (verifierH1(parsed.title).length > 0)
        issues.push(
          `titre ${(parsed.title ?? "").trim().length} caractères hors de 45-70 (reformule sans couper)`,
        );
      const metaDescLen = (parsed.metaDescription ?? "").length;
      if (metaDescLen < 120 || metaDescLen > 180)
        issues.push(`meta description ${metaDescLen} caractères hors cible 140-160`);
      // GEO-C : source absente = note de forme (journal à la fin), jamais une réécriture.
      // V-06 P0b (Sprint Correctif 2026-05-22) — gate anti-régurgitation Jaccard
      // 0.10 vs résumé RSS source. Si la similarité dépasse, l'article paraphrase
      // trop la source → re-write strict obligatoire.
      if (input.rssItemSummary) {
        const rssSim = checkRssSimilarity(bodyText, input.rssItemSummary, 0.1);
        if (!rssSim.passed) {
          issues.push(
            `similarité avec le résumé source ${rssSim.similarity.toFixed(3)} >= seuil ${rssSim.threshold} — ré-écris totalement (pas de paraphrase directe)`,
          );
        }
      }
      prevFeedback = `Score ${qualityScore}/100 insuffisant. Améliore : ${issues.join(" ; ")}.`;
    }

    if (!parsed) {
      throw new Error("blog-from-rss: aucun output valide après quality loop");
    }

    const bodySanitise = sanitizeContentGenHtmlSansH1(parsed.bodyHtml ?? "");
    parsed = {
      ...parsed,
      // Le modèle peut remettre du Markdown à la 2e passe : retiré après la sanitisation.
      bodyHtml: porteQualiteActive() ? retirerResidusMarkdownCorps(bodySanitise) : bodySanitise,
    };
    // Mesuré AVANT l'ajout des sources d'autorité et des liens internes : leurs libellés peuvent
    // porter le nom du flux (« Google », « OpenAI ») sans que l'article cite sa source.
    const sourceNommeeFinale = sourceNommeeDansTexte(
      parsed.bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
      input.rssSourceName,
    );
    // Actualité sans lien source : rien de réel à citer. On le trace et on marque la sortie pour
    // que la porte de complétude la compte à 0 source : elle ne la RETIENT que si
    // CONTENT_QUALITY_GATE_ENABLED === "true" ; sinon elle journalise seulement. Dans tous les cas
    // l'actualité part en tier_3 (non indexée).
    const sourceActualiteAbsente = !input.rssItemLink?.trim();
    if (sourceActualiteAbsente) {
      console.warn(
        `[blog-from-rss] job ${input.jobId} : aucun lien source (rssItemLink) — actualité sans source`,
      );
      await logStep(
        input.jobId,
        "validation",
        "Actualité sans lien source : classée tier_3, non indexée ; retenue seulement si la porte qualité est allumée",
        { source_actualite_absente: true },
      );
    }
    // Citations déterministes (2026-06-25) : sécurise l'intent informational
    // (≥3 citations) même si le LLM n'intègre aucun lien d'autorité. Idempotent.
    parsed = {
      ...parsed,
      bodyHtml: appendSourcesSection(
        parsed.bodyHtml,
        externalLinksCtx.links,
        // L'actualité elle-même (page réellement lue) ouvre la liste « Sources ».
        input.rssItemLink ? { url: input.rssItemLink, title: input.rssSourceName ?? null } : null,
      ),
    };
    // P1-12 — Injection liens internes contextuels post-LLM.
    if (input.primaryKeyword ?? topic) {
      parsed = {
        ...parsed,
        bodyHtml: injectInternalLinks(parsed.bodyHtml, input.primaryKeyword ?? topic),
      };
    }

    // B11c à la source : en DERNIER, pour que la réponse reste le premier bloc du corps.
    if (porteQualiteActive()) {
      parsed = {
        ...parsed,
        bodyHtml: garantirReponseSousH1(parsed.bodyHtml, parsed.directAnswer ?? ""),
        metaTitle: metaTitreActualite(parsed.metaTitle, parsed.title),
      };
    }

    const bodyText = parsed.bodyHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
    const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));
    const mentionedCities = extractMentionedCitiesFromText(bodyText, { maxCities: 20 });

    const finalInternalLinkCount =
      (parsed.bodyHtml.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length +
      (parsed.bodyHtml.match(/\[.*?\]\(\/[^)]+\)/g) ?? []).length;
    const readability = computeReadabilityFr(bodyText);
    const doctrine = await checkDoctrine(bodyText, { actualite: true });
    const seo = computeSeoScore({
      title: parsed.title ?? "",
      metaDescription: ajusterMetaDescription(parsed.metaDescription ?? ""),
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
      // Citations posées par appendSourcesSection ci-dessus (ligne ~372) — crédite
      // le compte réel au scorer (bug SEO 2026-07-03 : sinon 0/6 malgré les liens
      // présents dans le body → tier_3 injustifié + intentAligned KO).
      citationCount: externalLinksCtx.links.length,
      primaryKeyword: topic,
      searchIntent: input.targetSearchIntent,
      ...articlePageSeoDefaults(parsed.slug ?? "", "blog_from_rss"),
    });

    const qualityScore = qualityFromScores(seo.score, readability.score, doctrine.passed);

    // Revérification finale (la dernière passe n'est jamais acceptée par la boucle) : une
    // source nommée ou un H2 obligatoire absent ne part jamais en tier_1 ; passage tier_3.
    const h2ManquantsFinal = h2ObligatoiresManquants(parsed.bodyHtml);
    const sourceAbsenteFinale = !!input.rssSourceName?.trim() && !sourceNommeeFinale;
    const defautEditorial = h2ManquantsFinal.length > 0;
    if (sourceAbsenteFinale) {
      await logStep(
        input.jobId,
        "validation",
        "Note de forme : la source n'est pas nommée dans le texte (aucun refus, aucune réécriture)",
        { sourceNommee: false },
      );
    }
    if (defautEditorial) {
      await logStep(
        input.jobId,
        "rss_similarity_block",
        `Défaut après quality loop (H2 absents : ${h2ManquantsFinal.join(", ") || "aucun"} }) — tier_3 forcé`,
        { h2Manquants: h2ManquantsFinal },
      );
    }

    const soft404 = evaluateSoft404({
      wordCount,
      hasFullLocalBusinessJsonLd: false,
      hasLocalCase: false,
      faqCount: (parsed.faq ?? []).length,
    });

    // V-06 P0b — check final anti-régurgitation RSS source post-loop. Si la
    // similarité reste ≥ 0.10, downgrade tier_3_noindex_nofollow (modération
    // humaine obligatoire). On préserve aussi un audit log.
    const finalRssSim = input.rssItemSummary
      ? checkRssSimilarity(bodyText, input.rssItemSummary, 0.1)
      : { similarity: 0, threshold: 0.1, passed: true };

    if (!finalRssSim.passed) {
      await logStep(
        input.jobId,
        "rss_similarity_block",
        `Similarité résumé RSS ${finalRssSim.similarity.toFixed(3)} >= ${finalRssSim.threshold} après quality loop — tier_3 forcé`,
        { rssSimilarity: finalRssSim.similarity, threshold: finalRssSim.threshold },
      );
    }

    // Politique RSS (révisée 2026-07-01) : une news de qualité NAÎT tier_1_indexable
    // (cohérent avec le publish worker qui force tier_1, et avec la stratégie
    // « veille IA → Google News »). La MODÉRATION éventuelle est portée par
    // l'interrupteur `policies.newsAutoPublish` côté worker (OFF → review queue),
    // pas par un plafond de tier ici. Reste tier_3 si soft-404, doctrine KO, ou
    // régurgitation de la source RSS non résolue (V-06 P0b) — anti-plagiat/HCU.
    const indexationTier: GeneratorOutput["indexationTier"] =
      soft404.isSoft404 || defautEditorial || sourceActualiteAbsente
        ? "tier_3_noindex_nofollow"
        : doctrine.passed && qualityScore >= 55 && finalRssSim.passed
          ? "tier_1_indexable"
          : "tier_3_noindex_nofollow";

    const expertQuote = buildExpertQuote(expert, parsed.expertTake);

    return {
      title: parsed.title ?? "",
      metaTitle: parsed.metaTitle ?? "",
      metaDescription: ajusterMetaDescription(parsed.metaDescription ?? ""),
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
      ...(sourceActualiteAbsente ? { sourceActualiteAbsente: true } : {}),
      totalCostUsd: accumulatedCostUsd,
      citations: lastCitations,
      promptHash: lastPromptHash,
      selectedExternalLinkIds: externalLinksCtx.ids,
      mentionedCities,
    };
  },
};

/**
 * Helper appelé par `content-publish-worker` (Sprint 5) après publication
 * tier-1 d'un job `blog_from_rss` : construit le bloc JSON-LD NewsArticle à
 * injecter dans `<head>` de la page publiée. Le worker stocke ce JSON dans
 * `Article.jsonLd` pour rendu par `generateMetadata()` de la route.
 */
export function enrichOutputWithNewsArticleJsonLd(input: {
  readonly title: string;
  readonly metaDescription: string;
  readonly slug: string;
  readonly heroImageUrl?: string;
  readonly publishedAt: Date | string;
  readonly modifiedAt?: Date | string;
  readonly rssSourceUrl: string;
  readonly rssSourceName: string;
  readonly dateline?: string;
  readonly printSection?: string;
  readonly wordCount?: number;
  readonly readingTimeMinutes?: number;
}): Record<string, unknown> {
  const newsInput: NewsArticleJsonLdInput = {
    title: input.title,
    description: input.metaDescription,
    slug: input.slug,
    locale: "fr",
    publishedAt: input.publishedAt,
    updatedAt: input.modifiedAt ?? input.publishedAt,
    sourceUrl: input.rssSourceUrl,
    sourceName: input.rssSourceName,
    ...(input.heroImageUrl ? { imageUrl: input.heroImageUrl } : {}),
    ...(input.dateline ? { dateline: input.dateline } : {}),
    ...(input.printSection ? { printSection: input.printSection } : {}),
    ...(input.wordCount !== undefined ? { wordCount: input.wordCount } : {}),
    ...(input.readingTimeMinutes !== undefined
      ? { readingTimeMinutes: input.readingTimeMinutes }
      : {}),
  };
  return buildNewsArticleJsonLd(newsInput);
}
