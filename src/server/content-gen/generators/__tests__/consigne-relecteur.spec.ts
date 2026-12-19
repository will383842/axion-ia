/**
 * F132 — La consigne du relecteur humain (`improvementFeedback`) arrive au modèle à CHAQUE passe,
 * dans tous les types ; sans consigne, rien n'est ajouté aux prompts.
 * La 1re passe reste sous le seuil qualité (corps très court) : une 2e passe a donc lieu.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { writeFileSync } from "node:fs";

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
import { consigneDePasse, sectionConsignePlan } from "../consigne-passe";
import type { Generator, GeneratorBaseInput } from "../types";

const CONSIGNE = "CONSIGNE-RELECTEUR-F132 : raccourcis l'introduction";

const reponse = {
  title: "Automatisation comptable pour PME",
  metaTitle: "automatisation comptable : guide pratique PME",
  metaDescription: "d",
  slug: "automatisation-comptable",
  directAnswer: "r",
  faq: [],
  tags: [],
  keyTakeaway: "k",
  expertTake: "e",
  outline: [
    { h2: "Premier point", brief: "b1" },
    { h2: "Second point", brief: "b2" },
  ],
  bodyHtml: "<h2>Premier point</h2><p>Texte.</p>",
};

const base = {
  jobId: "job-test",
  targetSearchIntent: "informational",
  targetAudienceSize: "PME",
  primaryKeyword: "automatisation comptable",
};

const CAS: ReadonlyArray<readonly [string, Generator, string, Record<string, unknown>, boolean]> = [
  ["blog_article", blogArticleGenerator, "blog_article", {}, true],
  ["blog_from_keywords", blogFromKeywordsGenerator, "blog_from_keywords", {}, true],
  ["blog_from_title", blogFromTitleGenerator, "blog_from_title", {}, true],
  ["comparison", comparisonGenerator, "comparison", {}, true],
  ["barometer_insight", barometerInsightGenerator, "barometer_insight", {}, true],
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
    false,
  ],
  ["qa_derived", qaDerivedGenerator, "qa_derived", {}, false],
  ["faq_standalone", faqStandaloneGenerator, "faq_standalone", {}, false],
  ["faq_geo (v7)", faqGeoGenerator, "faq_geo", {}, false],
  ["what_is_x (v7)", whatIsXGenerator, "what_is_x", {}, false],
];

async function prompts(
  generateur: Generator,
  contentType: string,
  extra: Record<string, unknown>,
  consigne: string | undefined,
): Promise<string[]> {
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue({
    output: JSON.stringify(reponse),
    costUsd: 0,
    tokensInput: 1,
    tokensOutput: 1,
  });
  await generateur
    .generate({
      ...base,
      contentType,
      ...extra,
      ...(consigne ? { improvementFeedback: consigne } : {}),
    } as unknown as GeneratorBaseInput)
    .catch(() => undefined);
  return routerGenerate.mock.calls.map(([req]) => String(req.userPrompt));
}

beforeEach(() => routerGenerate.mockReset());

describe.each(CAS)(
  "%s : la consigne du relecteur",
  (nom, generateur, type, extra, enDeuxAppels) => {
    it("arrive à la 1re ET à la 2e passe (et au plan pour les types en deux appels)", async () => {
      const p = await prompts(generateur, type, extra, CONSIGNE);
      // Plan (si deux appels) + au moins deux passes d'écriture.
      expect(p.length).toBeGreaterThanOrEqual(enDeuxAppels ? 3 : 2);
      for (const prompt of p) expect(prompt).toContain(CONSIGNE);
      if (enDeuxAppels) {
        // Le plan est le seul appel qui ne demande pas de corps : il porte la consigne.
        const plans = p.filter((x) => x.includes("Prépare le PLAN"));
        expect(plans.length).toBeGreaterThan(0);
        for (const x of plans) expect(x).toContain("## Consigne du relecteur");
      }
    });

    it("sans consigne : aucun ajout dans les prompts", async () => {
      const p = await prompts(generateur, type, extra, undefined);
      expect(p.length).toBeGreaterThan(0);
      expect(p[0]).not.toContain("Consigne du relecteur");
      expect(p[0]).not.toContain("Retour qualité passe précédente");
      for (const prompt of p) expect(prompt).not.toContain("CONSIGNE-RELECTEUR");
      const dump = process.env["F132_DUMP_DIR"];
      if (dump) writeFileSync(`${dump}/${nom.replace(/\W+/g, "_")}.json`, JSON.stringify(p));
    });
  },
);

describe("blog_article : le plan garde le titre actuel", () => {
  it("en réécriture, le plan reçoit l'ancien titre et la règle de le garder", async () => {
    const p = await prompts(
      blogArticleGenerator,
      "blog_article",
      { ancienTitre: "Mon titre actuel", ancienMetaTitle: "Mon metaTitle actuel" },
      CONSIGNE,
    );
    const plan = p.find((x) => x.includes("Prépare le PLAN")) ?? "";
    expect(plan).toContain('Titre actuel : "Mon titre actuel"');
    expect(plan).toContain('metaTitle actuel : "Mon metaTitle actuel"');
    expect(plan).toContain("sauf si la consigne demande de les changer");
  });

  it("sans ancien titre : consigne seule, pas de règle de titre", async () => {
    const p = await prompts(blogArticleGenerator, "blog_article", {}, CONSIGNE);
    const plan = p.find((x) => x.includes("Prépare le PLAN")) ?? "";
    expect(plan).toContain(CONSIGNE);
    expect(plan).not.toContain("Titre actuel");
  });
});

describe("consigneDePasse / sectionConsignePlan (purs)", () => {
  it("joint consigne puis retour de passe, parties non vides, par une ligne vide", () => {
    expect(consigneDePasse("A", "B")).toBe("A\n\nB");
    expect(consigneDePasse(undefined, "B")).toBe("B");
    expect(consigneDePasse("A", "")).toBe("A");
    expect(consigneDePasse("  ", "")).toBe("");
    expect(consigneDePasse(undefined, "")).toBe("");
  });
  it("section du plan vide sans consigne", () => {
    expect(sectionConsignePlan({})).toBe("");
    expect(sectionConsignePlan({ ancienTitre: "T" })).toBe("");
  });
});

describe("guide_pilier : la consigne arrive aux sections", () => {
  const sections = [1, 2, 3, 4, 5, 6].map((position) => ({
    position,
    title: `Point ${position}`,
    brief: `b${position}`,
  }));
  async function appels(consigne: string | undefined): Promise<string[]> {
    routerGenerate.mockReset();
    routerGenerate.mockResolvedValue({
      output: JSON.stringify({ ...reponse, sections }),
      costUsd: 0,
      tokensInput: 1,
      tokensOutput: 1,
    });
    await guidePilierGenerator
      .generate({
        ...base,
        contentType: "guide_pilier",
        ...(consigne ? { improvementFeedback: consigne } : {}),
      } as unknown as GeneratorBaseInput)
      .catch(() => undefined);
    return routerGenerate.mock.calls.map(([req]) => String(req.userPrompt));
  }

  it("le plan ET chaque section portent la consigne", async () => {
    const p = await appels(CONSIGNE);
    const sectionsPrompts = p.filter((x) => x.startsWith("Rédige UNE section"));
    expect(sectionsPrompts.length).toBe(6);
    for (const x of p) expect(x).toContain(CONSIGNE);
  });

  it("sans consigne : les sections ne changent pas", async () => {
    const p = await appels(undefined);
    for (const x of p) expect(x).not.toContain("axes à renforcer");
  });
});
