/**
 * Règle de titre unique (21/12) : chaque générateur interpole REGLE_TITRES_PROMPT, ne porte plus
 * les anciennes consignes de titre, et un metaTitle hors règle déclenche la correction DÉJÀ en
 * place (aucun appel de plus que les 2 essais existants, rien n'est coupé).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("@/server/observatoire/snapshot", () => ({
  readLatestSnapshot: vi.fn(async () => ({
    totalResponses: 120,
    insights: { adoptionRate: 42 },
    distributions: {},
  })),
  countRealResponses: vi.fn(async () => 120),
}));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));

import { blogArticleGenerator } from "../blog-article";
import { blogFromKeywordsGenerator } from "../blog-from-keywords";
import { blogFromTitleGenerator } from "../blog-from-title";
import { comparisonGenerator } from "../comparison";
import { barometerInsightGenerator } from "../barometer-insight";
import { blogFromRssGenerator } from "../blog-from-rss";
import { qaDerivedGenerator } from "../qa-derived";
import { faqStandaloneGenerator } from "../faq-standalone";
import { guidePilierGenerator } from "../guide-pilier";
import { faqGeoGenerator, whatIsXGenerator } from "../v7-phase8-generators";
import { REGLE_TITRES_PROMPT } from "../../shared/titre-unique";
import type { Generator, GeneratorBaseInput } from "../types";

const BON = {
  title: "Automatisation comptable : gagnez du temps chaque mois",
  metaTitle: "Automatisation comptable : gagner du temps",
  metaDescription:
    "Automatisation comptable pour PME : étapes, outils et pièges à éviter pour gagner du temps chaque mois, sans perdre le contrôle de vos écritures ni de vos justificatifs.",
  slug: "automatisation-comptable",
  // 45 mots : sinon `generateAvecRelance` relance pour la réponse directe, pas pour le titre.
  directAnswer: Array.from({ length: 45 }, () => "mot").join(" "),
  faq: [],
  tags: [],
  keyTakeaway: "k",
  expertTake: "e",
  outline: [{ h2: "Premier point", brief: "b1" }],
  sections: [],
  bodyHtml: "<h1>Automatisation comptable</h1><h2>Premier point</h2><p>Texte.</p>",
};
const META_47 = "Automatisation comptable : gagner du temps mois"; // 47 caractères

const base = {
  jobId: "job-test",
  targetSearchIntent: "informational",
  targetAudienceSize: "PME",
  primaryKeyword: "automatisation comptable",
};

type Cas = readonly [string, Generator, string, Record<string, unknown>];
const AVEC_PLAN: ReadonlyArray<Cas> = [
  ["blog_article", blogArticleGenerator, "blog_article", {}],
  ["blog_from_keywords", blogFromKeywordsGenerator, "blog_from_keywords", {}],
  ["blog_from_title", blogFromTitleGenerator, "blog_from_title", {}],
  ["comparison", comparisonGenerator, "comparison", {}],
  ["barometer_insight", barometerInsightGenerator, "barometer_insight", {}],
];
const AUTRES: ReadonlyArray<Cas> = [
  [
    "blog_from_rss",
    blogFromRssGenerator,
    "blog_from_rss",
    {
      rssSourceName: "Source",
      rssItemTitle: "Titre RSS",
      rssItemSummary: "Résumé",
      rssItemLink: "https://exemple.fr/a",
    },
  ],
  ["qa_derived", qaDerivedGenerator, "qa_derived", {}],
  ["faq_standalone", faqStandaloneGenerator, "faq_standalone", {}],
  ["guide_pilier", guidePilierGenerator, "guide_pilier", {}],
  ["faq_geo", faqGeoGenerator, "faq_geo", {}],
  ["what_is_x", whatIsXGenerator, "what_is_x", {}],
];

const ANCIENNES = [
  /Best /,
  /Pain point/,
  /60-90/,
  /50-60/,
  /pour TPE\/PME/,
  /40 à 49/,
  /≤ 60 caractères/,
];

async function appels(g: Generator, type: string, extra: Record<string, unknown>) {
  await g
    .generate({ ...base, contentType: type, ...extra } as unknown as GeneratorBaseInput)
    .catch(() => undefined);
  return routerGenerate.mock.calls.map(
    ([req]) => req as { systemPrompt?: string; userPrompt: string },
  );
}

beforeEach(() => routerGenerate.mockReset());

describe.each([...AVEC_PLAN, ...AUTRES])("%s : prompt de titres", (_nom, g, type, extra) => {
  it("porte REGLE_TITRES_PROMPT et plus les anciennes consignes", async () => {
    routerGenerate.mockResolvedValue({
      output: JSON.stringify(BON),
      costUsd: 0,
      tokensInput: 1,
      tokensOutput: 1,
    });
    const c = await appels(g, type, extra);
    expect(c.length).toBeGreaterThan(0);
    const systems = c.map((x) => x.systemPrompt ?? "");
    expect(systems.some((s) => s.includes(REGLE_TITRES_PROMPT))).toBe(true);
    // La règle unique cite « Best … for … » pour l'INTERDIRE : on la retire avant de chercher.
    for (const s of systems)
      for (const re of ANCIENNES) expect(s.replace(REGLE_TITRES_PROMPT, "")).not.toMatch(re);
  });
});

describe.each(AVEC_PLAN)("%s : correction", (_nom, g, type, extra) => {
  it("un metaTitle de 47 caractères déclenche la correction déjà en place", async () => {
    expect(META_47).toHaveLength(47);
    let n = 0;
    routerGenerate.mockImplementation(async () => {
      n += 1;
      return {
        output: JSON.stringify(n === 1 ? { ...BON, metaTitle: META_47 } : BON),
        costUsd: 0,
        tokensInput: 1,
        tokensOutput: 1,
      };
    });
    const c = await appels(g, type, extra);
    expect(c[1]?.userPrompt).toContain("## Correction");
    expect(c[1]?.userPrompt).toContain("metaTitle hors de 38-45 caractères (47 actuellement)");
  });
});

describe.each([
  ["faq_geo", faqGeoGenerator, "faq_geo"],
  ["what_is_x", whatIsXGenerator, "what_is_x"],
] as const)("%s : mot-clé absent du H1 et du metaTitle", (_nom, g, type) => {
  it("trois essais sans le mot-clé : la dernière sortie est rendue, aucune exception", async () => {
    const SANS = {
      ...BON,
      title: "Un titre sans rapport avec le sujet demandé aujourd'hui",
      metaTitle: "Un autre titre sans rapport avec le sujet",
    };
    routerGenerate.mockResolvedValue({
      output: JSON.stringify(SANS),
      costUsd: 0,
      tokensInput: 1,
      tokensOutput: 1,
    });
    const r = await g.generate({
      ...base,
      contentType: type,
    } as unknown as GeneratorBaseInput);
    expect(r.title).toBe(SANS.title);
    expect(routerGenerate.mock.calls.length).toBeGreaterThan(1);
    const dernier = routerGenerate.mock.calls.at(-1)?.[0] as { userPrompt: string };
    expect(dernier.userPrompt).toMatch(/couvrir le mot-clé/);
  });
});
