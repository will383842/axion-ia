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
  motifInterdit,
  normaliserUrl,
  urlsDe,
  partCouverte,
  promptCorrection,
  retirerSources,
  ETENDUE_MAX,
  type RemplacementRefuse,
  type ReponseCorrection,
  type ResultatRemplacements,
} from "./correction-ciblee";

/** La correction ne peut pas se faire : l'ancien texte reste intact, la fiche revient en relecture. */
export class CorrectionImpossibleError extends Error {
  /** Dépense déjà engagée avant l'échec (appels payés cumulés), si elle est connue. */
  readonly coutUsd?: number;
  readonly tokens?: number;
  constructor(message: string, cumul?: { coutUsd?: number; tokens?: number }) {
    super(message);
    this.name = "CorrectionImpossibleError";
    if (cumul?.coutUsd !== undefined) this.coutUsd = cumul.coutUsd;
    if (cumul?.tokens !== undefined) this.tokens = cumul.tokens;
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

/**
 * Annulation du job (`JobAnnuleError`) ou interruption équivalente (`AbortError`), reconnue par son
 * nom : ce module ne dépend ni de Prisma ni de la file.
 */
export function estAnnulation(err: unknown): boolean {
  return err instanceof Error && (err.name === "JobAnnuleError" || err.name === "AbortError");
}

/** Pose le cumul payé sur l'erreur : un échec après un appel payé ne perd jamais la dépense. */
function avecCumul(err: unknown, cumul: { coutUsd: number; tokens: number }): unknown {
  // Une annulation de job remonte TELLE QUELLE : le worker la reconnaît par son type.
  if (estAnnulation(err)) return err;
  if (cumul.coutUsd <= 0 && cumul.tokens <= 0) return err;
  if (err instanceof CorrectionImpossibleError) {
    return new CorrectionImpossibleError(err.message, cumul);
  }
  const message = err instanceof Error ? err.message : String(err);
  const e = new CorrectionImpossibleError(
    `La correction a échoué après un appel au modèle : ${message}. L'ancien texte est conservé.`,
    cumul,
  );
  (e as { cause?: unknown }).cause = err;
  return e;
}

const DANGEREUX =
  /<\s*(?:script|iframe|object|embed|form|input|style|svg)\b|\son\w+\s*=|javascript:|data:text\/html|srcdoc|\sstyle\s*=/i;

/** Remplacement posé hors de toute balise et sans balise : il n'introduit aucun balisage. */
function segmentTexte(htmlAvant: string, seg: { debut: number; fin: number; remplace: string }) {
  if (/[<>]/.test(seg.remplace)) return false;
  const avant = htmlAvant.slice(0, seg.debut);
  if (avant.lastIndexOf("<") > avant.lastIndexOf(">")) return false; // dans une balise
  return !/[<>]/.test(htmlAvant.slice(seg.debut, seg.fin));
}

/**
 * HTML final assaini sans réécrire le texte non visé. Si l'ancien corps est déjà un point fixe de
 * l'assainisseur, assainir le tout ne touche que ce qui a changé. Sinon (entités normalisées…),
 * le corps assemblé n'est gardé tel quel que si les remplacements sont du texte pur et que rien
 * de dangereux n'y figure ; dans tous les autres cas, on assainit le tout : la sécurité prime.
 */
export function assainirCorrige(
  htmlAvant: string,
  assemble: string,
  segments: ReadonlyArray<{ debut: number; fin: number; remplace: string }>,
): string {
  if (sanitizeContentGenHtmlSansH1(htmlAvant) === htmlAvant) {
    return sanitizeContentGenHtmlSansH1(assemble);
  }
  if (!DANGEREUX.test(assemble) && segments.every((x) => segmentTexte(htmlAvant, x))) {
    return assemble;
  }
  return sanitizeContentGenHtmlSansH1(assemble);
}

export async function corrigerArticle(
  entree: EntreeCorrection,
  ports: PortsCorrection,
): Promise<GeneratorOutput> {
  const cumul = { coutUsd: 0, tokens: 0 };
  try {
    return await corrigerArticleInterne(entree, ports, cumul);
  } catch (err) {
    throw avecCumul(err, cumul);
  }
}

/** La passe a changé quelque chose : un remplacement, un champ, une FAQ ou une source retirée. */
function passeUtile(reponse: ReponseCorrection, resultat: ResultatRemplacements): boolean {
  const c = reponse.champs;
  return (
    resultat.appliques > 0 ||
    reponse.sourcesARetirer.length > 0 ||
    [c.title, c.metaTitle, c.metaDescription, c.directAnswer, c.keyTakeaway].some(nonVide) ||
    (c.faq?.length ?? 0) > 0 ||
    (c.faqSupprimees?.length ?? 0) > 0
  );
}

const memeTexte = (a: string, b: string): boolean => a.trim() === b.trim();

/**
 * Un même `cherche` proposé deux fois dans une réponse : le premier est gardé. Sans cela, le second
 * serait refusé comme « chevauchant » et la fusion écarterait les deux. Deux textes différents pour
 * le même passage : le second est signalé.
 */
function sansDoublons(lue: ReponseCorrection): ReponseCorrection {
  const vus = new Map<string, string>();
  const nonTraites = [...lue.nonTraites];
  const remplacements = lue.remplacements.filter((r) => {
    const k = r.cherche.trim();
    const deja = vus.get(k);
    if (deja === undefined) {
      vus.set(k, r.remplace);
      return true;
    }
    if (deja !== r.remplace) {
      nonTraites.push(`« ${k.slice(0, 120)} » : deux textes proposés, le premier est gardé`);
    }
    return false;
  });
  return { ...lue, remplacements, nonTraites };
}

/**
 * Fusion des deux passes, toujours positionnée sur le HTML d'ORIGINE : remplacements appliqués de la
 * 1re + ceux de la 2e non redondants (même `cherche` = redondant, la 1re réussie est gardée) ; champs
 * (la 2e complète ou corrige la 1re), FAQ, sources et points non traités réunis. Si la fusion est
 * impossible (elle perd une correction de la 1re, ou dépasse l'étendue permise), la meilleure passe
 * est gardée et le reste est signalé dans les points non traités.
 */
function fusionnerPasses(
  htmlAvant: string,
  premiere: ReponseCorrection,
  r1: ResultatRemplacements,
  seconde: ReponseCorrection,
  options: { urlsAutoriseesDans: string },
): { reponse: ReponseCorrection; resultat: ResultatRemplacements; nonTraites: string[] } {
  const refusees1 = new Set(r1.refuses.map((r) => r.cherche));
  const gardees1 = premiere.remplacements.filter((r) => !refusees1.has(r.cherche));
  const dejaVues = new Set(gardees1.map((r) => r.cherche.trim()));
  const nouvelles2 = seconde.remplacements.filter((r) => !dejaVues.has(r.cherche.trim()));
  const union = [...gardees1, ...nouvelles2];
  // La 2e passe reprend souvent un refus avec un autre `cherche` : impossible de les apparier à coup
  // sûr. S'il y a moins de reprises que de refus, ceux qui ne sont pas repris tels quels sont signalés.
  const reprises = new Set(seconde.remplacements.map((r) => r.cherche.trim()));
  const nonRepris =
    nouvelles2.length < r1.refuses.length
      ? r1.refuses
          .filter((r) => !reprises.has(r.cherche.trim()))
          .map((r) => `À vérifier, « ${r.cherche.slice(0, 120)} » : ${r.motif} (1re passe)`)
      : [];

  const faq = new Map<string, { question: string; answer: string }>();
  for (const q of [...(premiere.champs.faq ?? []), ...(seconde.champs.faq ?? [])]) {
    if (faq.has(cle(q.question)) && !nonVide(q.answer)) continue;
    faq.set(cle(q.question), q);
  }
  const champs = {
    ...premiere.champs,
    // Un champ vide de la 2e réponse n'efface jamais celui de la 1re.
    ...Object.fromEntries(
      Object.entries(seconde.champs).filter(([, v]) => typeof v === "string" && nonVide(v)),
    ),
    ...(faq.size > 0 ? { faq: [...faq.values()] } : {}),
    faqSupprimees: [
      ...new Set([
        ...(premiere.champs.faqSupprimees ?? []),
        ...(seconde.champs.faqSupprimees ?? []),
      ]),
    ],
  } as ReponseCorrection["champs"];
  const fusionnee: ReponseCorrection = {
    remplacements: union,
    champs,
    sourcesARetirer: [...new Set([...premiere.sourcesARetirer, ...seconde.sourcesARetirer])],
    nonTraites: [...new Set([...premiere.nonTraites, ...seconde.nonTraites])],
  };

  const rf = appliquerRemplacements(htmlAvant, union, options);
  const r2 = appliquerRemplacements(htmlAvant, seconde.remplacements, options);
  const fusionPossible =
    rf.appliques >= r1.appliques &&
    partCouverte(htmlAvant, rf.couvert) <= ETENDUE_MAX &&
    rf.refuses.every((x) => !gardees1.some((g) => memeTexte(g.cherche, x.cherche)));
  if (fusionPossible) {
    return { reponse: fusionnee, resultat: rf, nonTraites: nonRepris };
  }
  // Fusion impossible : meilleure passe (à égalité, la 1re), le reste est signalé.
  const secondeMieux =
    r2.appliques > r1.appliques && partCouverte(htmlAvant, r2.couvert) <= ETENDUE_MAX;
  const gardee = secondeMieux ? r2 : r1;
  const perdus = (secondeMieux ? r1 : r2).appliques;
  return {
    reponse: {
      ...fusionnee,
      remplacements: secondeMieux ? seconde.remplacements : premiere.remplacements,
    },
    resultat: gardee,
    nonTraites: [
      ...nonRepris,
      ...(perdus > 0
        ? [
            `Fusion des deux passes impossible : la ${secondeMieux ? "première" : "seconde"} passe n'est pas retenue (${perdus} remplacement(s) à refaire).`,
          ]
        : []),
    ],
  };
}

const cle = (q: string): string => q.replace(/\s+/g, " ").trim().toLowerCase();

async function corrigerArticleInterne(
  entree: EntreeCorrection,
  ports: PortsCorrection,
  cumul: { coutUsd: number; tokens: number },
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
    cumul.coutUsd = cout;
    cumul.tokens = tokensInput + tokensOutput;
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
    return sansDoublons(lue);
  };

  const options = { urlsAutoriseesDans: consigne };
  let reponse = await appeler();
  let resultat = appliquerRemplacements(htmlAvant, reponse.remplacements, options);
  const nonTraitesRelance: string[] = [];
  if (resultat.refuses.length > 0) {
    // UNE seule relance avec la liste des refus, puis FUSION : la 2e réponse n'efface jamais une
    // correction réussie de la 1re.
    const refus = resultat.refuses;
    try {
      const seconde = await appeler(refus);
      const fusion = fusionnerPasses(htmlAvant, reponse, resultat, seconde, options);
      reponse = fusion.reponse;
      resultat = fusion.resultat;
      nonTraitesRelance.push(...fusion.nonTraites);
    } catch (err) {
      // Une annulation de job remonte telle quelle, sans enveloppe de cumul.
      if (estAnnulation(err)) throw err;
      // Toute autre panne de la relance (illisible, tronquée, fournisseur, plafond) ne perd pas la
      // première passe si elle a appliqué quelque chose (coût déjà compté). Sinon elle remonte
      // (avec le cumul, voir `corrigerArticle`).
      if (!passeUtile(reponse, resultat)) throw err;
      const message = err instanceof Error ? err.message : String(err);
      nonTraitesRelance.push(
        `Relance non faite (${message.slice(0, 160)}) : première passe gardée, points refusés non retraités.`,
      );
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
  // Rien de changé : le corps ancien reste tel quel (pas de normalisation d'un texte non visé).
  const bodyHtml =
    htmlBrut === htmlAvant ? htmlAvant : assainirCorrige(htmlAvant, htmlBrut, resultat.segments);

  // Champs : mêmes contrôles que le corps (jetons, URL, « (source : »), contre l'ancienne valeur.
  const autorisees = new Set(urlsDe(consigne));
  const champs = reponse.champs;
  const nonTraitesChamps: string[] = [];
  const champTexte = (nom: string, nouveau: string | undefined): string => {
    const ancien = str(prev[nom]);
    if (!nonVide(nouveau)) return ancien;
    const n = nouveau.trim();
    if (n === ancien.trim()) return ancien;
    const motif = motifInterdit({ cherche: ancien, remplace: n }, ancien, autorisees);
    if (motif) {
      nonTraitesChamps.push(`Champ « ${nom} » conservé : ${motif}`);
      return ancien;
    }
    return n;
  };
  const title = champTexte("title", champs.title);
  const metaTitle = champTexte("metaTitle", champs.metaTitle);
  const metaDescription = champTexte("metaDescription", champs.metaDescription);
  const directAnswer = champTexte("directAnswer", champs.directAnswer);
  const keyTakeaway = champTexte("keyTakeaway", champs.keyTakeaway);

  // FAQ : fusion par question ; une question non visée n'est jamais perdue.
  const faqAvant = faqDe(prev["faq"]);
  let faq = faqAvant.map((q) => ({ ...q }));
  const aSupprimer = new Set((champs.faqSupprimees ?? []).map(cle).filter(Boolean));
  if (aSupprimer.size > 0) faq = faq.filter((q) => !aSupprimer.has(cle(q.question)));
  for (const q of (champs.faq ?? []).filter((x) => nonVide(x.question) && nonVide(x.answer))) {
    const i = faq.findIndex((x) => cle(x.question) === cle(q.question));
    const ancien = i >= 0 ? faq[i]! : { question: "", answer: "" };
    const nouveau = { question: q.question.trim(), answer: q.answer.trim() };
    if (i >= 0 && nouveau.answer === ancien.answer.trim()) continue;
    const motif = motifInterdit(
      {
        cherche: `${ancien.question} ${ancien.answer}`.trim(),
        remplace: `${nouveau.question} ${nouveau.answer}`,
      },
      `${ancien.question} ${ancien.answer}`,
      autorisees,
    );
    if (motif) {
      nonTraitesChamps.push(`FAQ « ${nouveau.question.slice(0, 80)} » conservée : ${motif}`);
      continue;
    }
    if (i >= 0) faq[i] = { question: ancien.question, answer: nouveau.answer };
    else faq.push(nouveau);
  }
  const faqChangee = JSON.stringify(faq) !== JSON.stringify(faqAvant);

  const champsChanges = [
    title !== str(prev["title"]),
    metaTitle !== str(prev["metaTitle"]),
    metaDescription !== str(prev["metaDescription"]),
    directAnswer !== str(prev["directAnswer"]),
    keyTakeaway !== str(prev["keyTakeaway"]),
    faqChangee,
  ].filter(Boolean).length;
  const corpsChange = bodyHtml !== htmlAvant;
  // Sources réellement retirées : un lien du corps a disparu, ou une citation a été écartée.
  const retireeTot = new Set(sourcesRetirees);
  const citationsAvant = Array.isArray(prev["citations"]) ? (prev["citations"] as unknown[]) : [];
  const citationRetiree = citationsAvant.some((c) => {
    const url = (c as Record<string, unknown> | null)?.["url"];
    return typeof url === "string" && retireeTot.has(normaliserUrl(url));
  });
  const sourcesChangees = htmlBrut !== resultat.html || citationRetiree;
  const corpsChangeParRemplacement = resultat.appliques > 0 || champsChanges > 0;
  if (!corpsChange && champsChanges === 0 && !sourcesChangees) {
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
    ...nonTraitesChamps,
    ...nonTraitesRelance,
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
    correctionHumaine: {
      pointsNonTraites: nonTraites,
      appliques:
        resultat.appliques +
        champsChanges +
        (sourcesChangees && !corpsChangeParRemplacement ? 1 : 0),
    },
  };
}
