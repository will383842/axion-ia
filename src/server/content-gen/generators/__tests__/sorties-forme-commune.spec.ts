import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { routerGenerate, reseau } = vi.hoisted(() => ({ routerGenerate: vi.fn(), reseau: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("../../shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { bannedPhrase: { findMany: vi.fn(async () => []) } },
}));
vi.mock("@/server/observatoire/snapshot", () => ({
  readLatestSnapshot: vi.fn(async () => ({
    totalResponses: 120,
    insights: { adoptionRate: 42 },
    distributions: {},
  })),
  countRealResponses: vi.fn(async () => 120),
}));
vi.mock("../../quality", async (orig) => ({
  ...(await orig<typeof import("../../quality")>()),
  runMultiJudge: vi.fn(async () => ({ consensusScore: 80, tieBreakerUsed: false, variance: 0 })),
  scanWithOriginalityAi: vi.fn(async () => ({ costUsd: 0, fallback: true })),
  passesOriginalityGate: vi.fn(() => ({ passed: true, reason: null })),
}));
vi.mock("../../lib/couts-tiers", () => ({ inscrireCoutOriginality: vi.fn(async () => undefined) }));

import { getGenerator, REGISTRY_CONTENT_TYPES } from "../index";
import type { GeneratorBaseInput, GeneratorOutput } from "../types";
import { checkDoctrine } from "../../quality/doctrine-check";
import { fautesAnciensSlogans, surfaceDepuisSortie } from "../../quality/doctrine-surface";
import { parseFaqItems } from "../../shared/faq-items";
import { MOT_CLE, SECTION_GUIDE, SORTIE_MODELE, TITRE } from "./_sortie-modele-figee";

const SOCLE = [
  "bodyHtml",
  "bodyText",
  "citations",
  "directAnswer",
  "expertQuote",
  "faq",
  "indexationTier",
  "keyTakeaway",
  "metaDescription",
  "metaTitle",
  "promptHash",
  "qualityScore",
  "readabilityScore",
  "readingTimeMinutes",
  "selectedExternalLinkIds",
  "seoScore",
  "slug",
  "tags",
  "title",
  "totalCostUsd",
  "totalTokens",
  "wordCount",
];
const A_PLAN = ["blog_article", "blog_from_keywords", "blog_from_title", "comparison"];
const EN_PLUS: Record<string, string[]> = {
  ...Object.fromEntries(
    A_PLAN.map((t) => [t, ["kbEntryIds", "mentionedCities", "plannedH2Count"]]),
  ),
  barometer_insight: ["kbEntryIds", "plannedH2Count"],
  blog_from_rss: ["mentionedCities"],
  faq_standalone: ["mentionedCities"],
  qa_derived: ["mentionedCities"],
  guide_pilier: ["faqJson", "kbEntryIds", "mentionedCities"],
};
const PHASE8 = ["kbEntryIds"];

const entree = (type: string) =>
  ({
    jobId: "job-l604",
    contentType: type,
    targetSearchIntent: "informational",
    targetAudienceSize: "PME",
    primaryKeyword: type === "blog_from_title" ? TITRE : MOT_CLE,
    ...(type === "blog_from_rss"
      ? {
          rssSourceName: "Journal Exemple",
          rssItemTitle: "Automatisation comptable en Europe",
          rssItemSummary: "Un résumé court.",
          rssItemLink: "https://www.example.org/actualite",
        }
      : {}),
  }) as unknown as GeneratorBaseInput;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T08:00:00Z"), toFake: ["Date"] });
  for (const v of [
    "CONTENT_PORTE_QUALITE",
    "CONTENU_GUIDE_CONVICTION_V1",
    "QUALITY_PROFILES_ENABLED",
    "CONTENT_GEN_BLOG_CLAUDE",
    "CONTENT_EQUIPE_EDITORIALE",
  ])
    vi.stubEnv(v, "false");
  vi.stubGlobal("fetch", reseau);
  reseau.mockReset();
  routerGenerate.mockReset();
  routerGenerate.mockImplementation(
    async (r: { contentType: string; responseFormatJson?: boolean }) => ({
      output:
        r.contentType === "guide_pilier" && !r.responseFormatJson
          ? SECTION_GUIDE
          : JSON.stringify(SORTIE_MODELE),
      model: "modele-factice",
      costUsd: 0.001,
      tokensInput: 10,
      tokensOutput: 20,
      citations: [],
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each([...REGISTRY_CONTENT_TYPES])("forme de la sortie : %s", (type) => {
  const produire = (): Promise<GeneratorOutput> => getGenerator(type).generate(entree(type));

  it("rend exactement les champs attendus, avec le bon type", async () => {
    const s = await produire();
    expect(Object.keys(s).sort()).toEqual([...SOCLE, ...(EN_PLUS[type] ?? PHASE8)].sort());
    for (const c of [
      "title",
      "metaTitle",
      "metaDescription",
      "slug",
      "directAnswer",
      "bodyHtml",
      "bodyText",
    ] as const)
      expect(typeof s[c] === "string" && s[c].length > 0, c).toBe(true);
    for (const c of ["qualityScore", "seoScore", "readabilityScore"] as const) {
      expect(s[c], c).toBeGreaterThanOrEqual(0);
      expect(s[c], c).toBeLessThanOrEqual(100);
    }
    expect(["tier_1_indexable", "tier_2_noindex_follow", "tier_3_noindex_nofollow"]).toContain(
      s.indexationTier,
    );
    expect(s.promptHash).toMatch(/^[0-9a-f]{64}$/);
    expect(s.totalCostUsd).toBeGreaterThan(0);
    expect(s.totalTokens).toBeGreaterThan(0);
    expect(Number.isInteger(s.readingTimeMinutes) && s.readingTimeMinutes >= 1).toBe(true);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it("transporte les textes du modèle sans les couper ni les renommer", async () => {
    const s = await produire();
    expect(s.title).toBe(TITRE);
    expect(s.metaTitle).toBe(SORTIE_MODELE.metaTitle);
    expect(s.metaDescription).toBe(SORTIE_MODELE.metaDescription);
    expect(s.slug).toBe("automatisation-comptable");
    expect(s.directAnswer).toBe(SORTIE_MODELE.directAnswer);
    expect(s.tags).toEqual(["ia", "comptabilite"]);
    expect(s.keyTakeaway).toBe("Commencez par une seule tâche.");
    expect(s.expertQuote).toEqual({
      name: "Axion-IA",
      title: "Point de vue d'Axion-IA.com",
      text: "Commencez petit, puis élargissez.",
    });
    expect(s.faq).toEqual(SORTIE_MODELE.faq.map(({ q, a }) => ({ question: q, answer: a })));
    expect(parseFaqItems(s.faqJson ?? s.faq)).toEqual(s.faq);
  });

  it("rend un corps assaini et un texte brut sans balise", async () => {
    const s = await produire();
    const horsJsonLd = s.bodyHtml.replace(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/g,
      "",
    );
    expect(horsJsonLd).not.toMatch(/<script|onclick|piege/i);
    expect(s.bodyHtml.match(/<h1\b/g)?.length ?? 0).toBe(type === "qa_derived" ? 1 : 0);
    expect(s.bodyText).not.toMatch(/[<>]|\s{2,}|@context/);
    if (s.plannedH2Count !== undefined) expect(s.plannedH2Count).toBe(3);
  });

  it("n'ajoute aucun ancien slogan ni mention interdite, et n'appelle pas le réseau", async () => {
    const s = await produire();
    expect(fautesAnciensSlogans(s, { nouveauContenu: true })).toEqual([]);
    const surface = Object.values(surfaceDepuisSortie(s)).filter(Boolean).join("\n");
    expect((await checkDoctrine(surface)).blockingViolations).toEqual([]);
    expect(reseau).not.toHaveBeenCalled();
  });
});
