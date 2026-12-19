/**
 * F135 — Corriger un article au lieu de le réécrire (entrées/sorties par ports).
 *
 * Reçoit l'ancienne sortie et la consigne d'un relecteur humain, fait UN appel au modèle (plus une
 * seule relance si des remplacements sont refusés), applique les remplacements sur l'ancien HTML
 * et recalcule les notes. Rend une sortie construite CHAMP PAR CHAMP : jamais `{ ...prev }`, pour
 * qu'aucune ancienne preuve (fact-check, barrières, équipe, dérogation) ne couvre un texte modifié.
 *
 * Ne rappelle PAS `injectExternalLinks`, `appendSourcesSection` ni `injectInternalLinks`.
 */
import { extractMentionedCitiesFromText } from "@/lib/geo/extract-mentioned-cities";
import { hashPrompt } from "../provenance/provenance-logger";
import { MAX_TOKENS_EXPANSION_CLAUDE, maxTokensChemin } from "../providers/blog-claude-budgets";
import type { GenerationRequest } from "../providers/IProvider";
import { articlePageSeoDefaults, qualityFromScores } from "../quality/article-quality";
import { computeReadabilityFr } from "../quality/readability";
import { buildAuxBodyText, computeSeoScore } from "../quality/seo-score";
import { evaluateSoft404 } from "../quality/soft-404-gate";
import { sanitizeContentGenHtmlSansH1 } from "../shared/html-sanitizer";
import type { GeneratorOutput } from "../generators/types";
import {
  appliquerRemplacements,
  lireReponseCorrection,
  normaliserUrl,
  partCouverte,
  promptCorrection,
  retirerSources,
  ETENDUE_MAX,
  type RemplacementRefuse,
  type ReponseCorrection,
} from "./correction-ciblee";

/** La correction ne peut pas se faire : l'ancien texte reste intact, la fiche revient en relecture. */
export class CorrectionImpossibleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CorrectionImpossibleError";
  }
}

export interface ReponseGeneration {
  readonly output: string;
  readonly costUsd: number;
  readonly tokensInput: number;
  readonly tokensOutput: number;
  readonly tronque?: boolean;
}

export interface PortsCorrection {
  readonly generer: (requete: GenerationRequest) => Promise<ReponseGeneration>;
  readonly checkDoctrine: (texte: string) => Promise<{ passed: boolean }>;
}

export interface EntreeCorrection {
  readonly jobId: string;
  readonly contentType: string;
  readonly consigne: string;
  readonly prev: Record<string, unknown>;
  readonly primaryKeyword?: string;
  readonly targetSearchIntent?: NonNullable<Parameters<typeof computeSeoScore>[0]["searchIntent"]>;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const nombre = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;
const nonVide = (v: string | undefined): v is string => v !== undefined && v.trim().length > 0;
const compterH2 = (html: string): number => (html.match(/<h2\b/gi) ?? []).length;

function faqDe(v: unknown): { question: string; answer: string }[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((q) => {
    if (typeof q !== "object" || q === null) return [];
    const o = q as Record<string, unknown>;
    return typeof o["question"] === "string" && typeof o["answer"] === "string"
      ? [{ question: o["question"], answer: o["answer"] }]
      : [];
  });
}

export async function corrigerArticle(
  entree: EntreeCorrection,
  ports: PortsCorrection,
): Promise<GeneratorOutput> {
  const { prev, consigne } = entree;
  const htmlAvant = str(prev["bodyHtml"]);
  if (!nonVide(str(prev["title"])) || !nonVide(htmlAvant)) {
    throw new CorrectionImpossibleError("Article sans titre ni corps : rien à corriger.");
  }

  let cout = 0;
  let tokensInput = 0;
  let tokensOutput = 0;
  let dernierPrompt = "";
  const appeler = async (
    refuses?: ReadonlyArray<RemplacementRefuse>,
  ): Promise<ReponseCorrection> => {
    const p = promptCorrection({ consigne, prev, ...(refuses ? { refuses } : {}) });
    dernierPrompt = `${p.systemPrompt}\n${p.userPrompt}`;
    const r = await ports.generer({
      jobId: entree.jobId,
      contentType: entree.contentType,
      role: "text",
      blogClaudeRole: "ecriture",
      responseFormatJson: true,
      systemPrompt: p.systemPrompt,
      userPrompt: p.userPrompt,
      maxTokens: maxTokensChemin(entree.contentType, 8_000, MAX_TOKENS_EXPANSION_CLAUDE),
      temperature: 0.2,
    });
    cout += r.costUsd;
    tokensInput += r.tokensInput;
    tokensOutput += r.tokensOutput;
    if (r.tronque === true) {
      throw new CorrectionImpossibleError(
        "La réponse du modèle a été coupée : l'ancien texte est conservé. Réessayez ou utilisez Régénérer.",
      );
    }
    const lue = lireReponseCorrection(r.output);
    if (lue === null) {
      throw new CorrectionImpossibleError(
        "La réponse du modèle est illisible : l'ancien texte est conservé.",
      );
    }
    return lue;
  };

  const options = { urlsAutoriseesDans: consigne };
  let reponse = await appeler();
  let resultat = appliquerRemplacements(htmlAvant, reponse.remplacements, options);
  if (resultat.refuses.length > 0) {
    // UNE seule relance avec la liste des refus, puis application partielle.
    const refus = resultat.refuses;
    try {
      const seconde = await appeler(refus);
      const r2 = appliquerRemplacements(htmlAvant, seconde.remplacements, options);
      if (r2.appliques >= resultat.appliques) {
        reponse = seconde;
        resultat = r2;
      }
    } catch (err) {
      // Une relance qui échoue ne perd pas la première passe (le coût déjà engagé est compté).
      if (!(err instanceof CorrectionImpossibleError)) throw err;
    }
  }

  if (partCouverte(htmlAvant, resultat.couvert) > ETENDUE_MAX) {
    throw new CorrectionImpossibleError(
      "La demande touche plus de la moitié de l'article : utilisez Régénérer.",
    );
  }

  const sourcesRetirees = [
    ...new Set([
      ...(Array.isArray(prev["sourcesRetirees"])
        ? (prev["sourcesRetirees"] as unknown[]).filter((u): u is string => typeof u === "string")
        : []),
      ...reponse.sourcesARetirer.map(normaliserUrl).filter(Boolean),
    ]),
  ];
  const htmlBrut = retirerSources(resultat.html, reponse.sourcesARetirer);
  const bodyHtml = sanitizeContentGenHtmlSansH1(htmlBrut);

  const champs = reponse.champs;
  const title = nonVide(champs.title) ? champs.title.trim() : str(prev["title"]);
  const metaTitle = nonVide(champs.metaTitle) ? champs.metaTitle.trim() : str(prev["metaTitle"]);
  const metaDescription = nonVide(champs.metaDescription)
    ? champs.metaDescription.trim()
    : str(prev["metaDescription"]);
  const directAnswer = nonVide(champs.directAnswer)
    ? champs.directAnswer.trim()
    : str(prev["directAnswer"]);
  const keyTakeaway = nonVide(champs.keyTakeaway)
    ? champs.keyTakeaway.trim()
    : str(prev["keyTakeaway"]);
  const faq =
    champs.faq && champs.faq.length > 0
      ? champs.faq.filter((q) => nonVide(q.question) && nonVide(q.answer))
      : faqDe(prev["faq"]);

  const nbChamps = Object.values(champs).filter((v) => v !== undefined).length;
  if (htmlBrut === htmlAvant && nbChamps === 0) {
    throw new CorrectionImpossibleError(
      "Aucun point n'a pu être corrigé : l'ancien texte est conservé.",
    );
  }

  const bodyText = bodyHtml
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
  const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));
  const mentionedCities = extractMentionedCitiesFromText(bodyText, { maxCities: 20 });
  const slug = str(prev["slug"]);

  const internes =
    (bodyHtml.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length +
    (bodyHtml.match(/\[.*?\]\(\/[^)]+\)/g) ?? []).length;
  const citationCount = (bodyHtml.match(/<a\b[^>]*href="https?:\/\//gi) ?? []).length;
  const readability = computeReadabilityFr(bodyText);
  const doctrine = await ports.checkDoctrine(bodyText);
  const seo = computeSeoScore({
    title,
    metaDescription,
    bodyHtml,
    bodyText,
    auxBodyText: buildAuxBodyText({
      directAnswer,
      faq: faq.map((q) => ({ q: q.question, a: q.answer })),
      keyTakeaway,
    }),
    directAnswer,
    faqCount: faq.length,
    internalLinkCount: internes,
    citationCount,
    ...(entree.primaryKeyword ? { primaryKeyword: entree.primaryKeyword } : {}),
    motCleNaturel: true,
    ...(entree.targetSearchIntent ? { searchIntent: entree.targetSearchIntent } : {}),
    ...articlePageSeoDefaults(slug, entree.contentType),
  });
  const qualityScore = qualityFromScores(seo.score, readability.score, doctrine.passed);
  const soft404 = evaluateSoft404({
    wordCount,
    hasFullLocalBusinessJsonLd: false,
    hasLocalCase: false,
    faqCount: faq.length,
  });
  const ancre = Array.isArray(prev["kbEntryIds"]) && (prev["kbEntryIds"] as unknown[]).length > 0;
  const indexationTier: GeneratorOutput["indexationTier"] = soft404.isSoft404
    ? "tier_3_noindex_nofollow"
    : doctrine.passed && qualityScore >= 70 && ancre
      ? "tier_1_indexable"
      : doctrine.passed && qualityScore >= 55
        ? "tier_2_noindex_follow"
        : "tier_3_noindex_nofollow";

  const h2Avant = compterH2(htmlAvant);
  const h2Prevus = nombre(prev["plannedH2Count"]);
  const retiree = new Set(sourcesRetirees);
  const citations = (
    Array.isArray(prev["citations"])
      ? (prev["citations"] as unknown[]).filter(
          (c): c is { url: string; title: string; publishedAt?: string } =>
            typeof c === "object" &&
            c !== null &&
            typeof (c as Record<string, unknown>)["url"] === "string" &&
            typeof (c as Record<string, unknown>)["title"] === "string",
        )
      : []
  ).filter((c) => !retiree.has(normaliserUrl(c.url)));

  const quote = prev["expertQuote"] as GeneratorOutput["expertQuote"] | undefined;
  const ids = Array.isArray(prev["selectedExternalLinkIds"])
    ? (prev["selectedExternalLinkIds"] as unknown[]).filter(
        (x): x is string => typeof x === "string",
      )
    : undefined;
  const kbIds = Array.isArray(prev["kbEntryIds"])
    ? (prev["kbEntryIds"] as unknown[]).filter((x): x is string => typeof x === "string")
    : undefined;
  const tags = Array.isArray(prev["tags"])
    ? (prev["tags"] as unknown[]).filter((x): x is string => typeof x === "string")
    : [];

  const nonTraites = [
    ...reponse.nonTraites,
    ...resultat.refuses.map((r) => `« ${r.cherche.slice(0, 120)} » : ${r.motif}`),
  ];

  // Liste blanche : champ par champ, jamais `{ ...prev }`.
  return {
    title,
    metaTitle,
    metaDescription,
    slug,
    directAnswer,
    bodyHtml,
    bodyText,
    faq: faq.map((q) => ({ question: q.question, answer: q.answer })),
    ...(keyTakeaway.trim() ? { keyTakeaway } : {}),
    ...(quote && typeof quote === "object" && typeof quote.text === "string"
      ? { expertQuote: quote }
      : {}),
    tags,
    indexationTier,
    qualityScore,
    seoScore: seo.score,
    readabilityScore: readability.score,
    wordCount,
    ...(h2Prevus !== undefined
      ? { plannedH2Count: Math.max(0, h2Prevus + (compterH2(bodyHtml) - h2Avant)) }
      : {}),
    readingTimeMinutes,
    totalTokens: tokensInput + tokensOutput,
    totalCostUsd: cout,
    citations,
    promptHash: hashPrompt(dernierPrompt),
    ...(ids ? { selectedExternalLinkIds: ids } : {}),
    ...(kbIds ? { kbEntryIds: kbIds } : {}),
    mentionedCities,
    ...(sourcesRetirees.length > 0 ? { sourcesRetirees } : {}),
    correctionHumaine: { pointsNonTraites: nonTraites, appliques: resultat.appliques },
  };
}
