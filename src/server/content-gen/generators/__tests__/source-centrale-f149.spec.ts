/**
 * F149 — source centrale : le marqueur des situations types est présent (au plus une fois par appel)
 * quand les deux interrupteurs sont allumés et que la MATRICE l'autorise, absent sinon.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("@/lib/prisma", () => ({
  prisma: { bannedPhrase: { findMany: vi.fn(async () => []) } },
}));
vi.mock("@/server/observatoire/snapshot", () => ({
  readLatestSnapshot: vi.fn(async () => ({
    totalResponses: 120,
    insights: {},
    distributions: {},
  })),
  countRealResponses: vi.fn(async () => 120),
}));

import { blogFromTitleGenerator } from "../blog-from-title";
import { blogArticleGenerator } from "../blog-article";
import { blogFromKeywordsGenerator } from "../blog-from-keywords";
import { blogFromRssGenerator } from "../blog-from-rss";
import { comparisonGenerator } from "../comparison";
import { faqStandaloneGenerator } from "../faq-standalone";
import { qaDerivedGenerator } from "../qa-derived";
import { guidePilierGenerator } from "../guide-pilier";
import { barometerInsightGenerator } from "../barometer-insight";
import {
  vsComparatorGenerator,
  alternativeToGenerator,
  topXInYGenerator,
  howToXInYGenerator,
  bestForXInYGenerator,
  calculatorRoiGenerator,
  glossaryTermGenerator,
  whatIsXGenerator,
  faqGeoGenerator,
  caseStudyLocalGenerator,
  longTailKeywordGenerator,
  painPointSolutionGenerator,
} from "../v7-phase8-generators";

import type { Generator, GeneratorBaseInput } from "../types";

import { MARQUEUR_SITUATIONS } from "../../../realisations-concretes/selection";
import { MATRICE } from "../../source-centrale";

const fabrique = (contentType: string, extra: object = {}) =>
  ({
    jobId: "job-f149",
    contentType,
    targetSearchIntent: "informational",
    targetAudienceSize: "PME",
    primaryKeyword: "devis chantier",
    targetSecteur: "btp_immobilier",
    ...extra,
  }) as unknown as GeneratorBaseInput;

async function appels(gen: Generator, input: GeneratorBaseInput): Promise<string[]> {
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue({ output: "{}", costUsd: 0, tokensInput: 1, tokensOutput: 1 });
  await gen.generate(input).catch(() => undefined);
  return routerGenerate.mock.calls.map(
    ([req]) => `${String(req.systemPrompt)}\n<<USER>>\n${String(req.userPrompt)}`,
  );
}

const CLES = ["CONTENU_GUIDE_CONVICTION_V1", "CONTENU_SITUATIONS_V1"] as const;
const sauve = Object.fromEntries(CLES.map((k) => [k, process.env[k]]));
beforeEach(() => {
  for (const k of CLES) delete process.env[k];
});
afterEach(() => {
  for (const k of CLES) {
    if (sauve[k] === undefined) delete process.env[k];
    else process.env[k] = sauve[k];
  }
});

const compte = (t: string) => t.split(MARQUEUR_SITUATIONS).length - 1;

interface CasF149 {
  readonly type: string;
  readonly gen: Generator;
  readonly extra?: object;
}
const CAS_BRUTS: ReadonlyArray<readonly [string, Generator, object?]> = [
  ["blog_from_keywords", blogFromKeywordsGenerator],
  ["blog_from_rss", blogFromRssGenerator, { rssItemTitle: "Une actualité" }],
  ["comparison", comparisonGenerator],
  ["faq_standalone", faqStandaloneGenerator],
  ["qa_derived", qaDerivedGenerator],
  ["guide_pilier", guidePilierGenerator],
  ["barometer_insight", barometerInsightGenerator],
  ["vs_comparator", vsComparatorGenerator],
  ["alternative_to", alternativeToGenerator],
  ["top_x_in_y", topXInYGenerator],
  ["best_for_x_in_y", bestForXInYGenerator],
  ["calculator_roi", calculatorRoiGenerator],
  ["glossary_term", glossaryTermGenerator],
  ["case_study_local", caseStudyLocalGenerator],
  ["long_tail_keyword", longTailKeywordGenerator],
  ["pain_point_solution", painPointSolutionGenerator],
  ["how_to_x_in_y", howToXInYGenerator],
  ["what_is_x", whatIsXGenerator],
  ["faq_geo", faqGeoGenerator],
  [
    "blog_from_title",
    blogFromTitleGenerator,
    { primaryKeyword: "devis chantier", title: "Mieux chiffrer un chantier" },
  ],
  ["blog_article", blogArticleGenerator],
];

const CAS: ReadonlyArray<CasF149> = CAS_BRUTS.map(([type, gen, extra]) => ({
  type,
  gen,
  ...(extra ? { extra } : {}),
}));

describe.each(CAS)("$type", ({ type, gen, extra }) => {
  const attendu = MATRICE[type as keyof typeof MATRICE].situations;

  it(`interrupteurs allumés : marqueur ${attendu ? "présent (au plus une fois par appel)" : "absent"}`, async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    process.env.CONTENU_SITUATIONS_V1 = "true";
    const liste = await appels(gen, fabrique(type, extra));
    expect(liste.length).toBeGreaterThan(0);
    for (const p of liste) expect(compte(p)).toBeLessThanOrEqual(1);
    const total = liste.reduce((n, p) => n + compte(p), 0);
    if (attendu) expect(total).toBeGreaterThanOrEqual(1);
    else expect(total).toBe(0);
  });

  it("interrupteurs éteints : marqueur absent", async () => {
    const liste = await appels(gen, fabrique(type, extra));
    expect(liste.join("")).not.toContain(MARQUEUR_SITUATIONS);
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    expect((await appels(gen, fabrique(type, extra))).join("")).not.toContain(MARQUEUR_SITUATIONS);
    delete process.env.CONTENU_GUIDE_CONVICTION_V1;
    process.env.CONTENU_SITUATIONS_V1 = "true";
    expect((await appels(gen, fabrique(type, extra))).join("")).not.toContain(MARQUEUR_SITUATIONS);
  });
});

describe("MATRICE", () => {
  it("couvre toutes les valeurs de l'enum ContentType", () => {
    const schema = readFileSync(join(process.cwd(), "prisma/schema.prisma"), "utf8");
    const bloc = /enum ContentType \{([^}]*)\}/.exec(schema)![1]!;
    const valeurs = bloc
      .split("\n")
      .map((l) => l.replace(/\/\/.*$/, "").trim())
      .filter(Boolean);
    expect(valeurs.length).toBeGreaterThan(20);
    expect(Object.keys(MATRICE).sort()).toEqual([...valeurs].sort());
  });
});
