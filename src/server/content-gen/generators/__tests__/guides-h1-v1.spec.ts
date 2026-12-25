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

import { getGenerator } from "../index";
import type { GeneratorBaseInput } from "../types";
import { sanitizeContentGenHtml } from "../../shared/html-sanitizer";
import { CORPS, MOT_CLE, SECTION_GUIDE, SORTIE_MODELE, TITRE } from "./_sortie-modele-figee";

// H1 écrit par le modèle : le titre à la casse, aux espaces, à la ponctuation et aux entités près.
const H1_TITRE =
  "<h1>  AUTOMATISATION&nbsp;comptable —  gagnez du <em>temps</em>, chaque mois !</h1>";
const TEXTE_H1_TITRE = /AUTOMATISATION/;
const H1_AUTRE = '<h1 id="autre">Un tout autre intertitre</h1>';

const modele = (h1: string) =>
  routerGenerate.mockImplementation(
    async (r: { contentType: string; responseFormatJson?: boolean }) => ({
      output:
        r.contentType === "guide_pilier" && !r.responseFormatJson
          ? SECTION_GUIDE
          : JSON.stringify({
              ...SORTIE_MODELE,
              bodyHtml: `${h1}\n${CORPS}`,
              answerHtml: `${h1}\n${CORPS}`,
            }),
      model: "modele-factice",
      costUsd: 0.001,
      tokensInput: 10,
      tokensOutput: 20,
      citations: [],
    }),
  );

const produire = (type: string) =>
  getGenerator(type as never).generate({
    jobId: "job-guides-h1",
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
  } as unknown as GeneratorBaseInput);

// Les trois points d'appel couvrent les 12 types « phase 8 », la FAQ et la Q/R.
const TYPES = [
  "long_tail_keyword",
  "pain_point_solution",
  "vs_comparator",
  "alternative_to",
  "top_x_in_y",
  "how_to_x_in_y",
  "best_for_x_in_y",
  "calculator_roi",
  "glossary_term",
  "what_is_x",
  "faq_geo",
  "case_study_local",
  "faq_standalone",
  "qa_derived",
];
const ETEINTS = [undefined, "", "1", "TRUE"];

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
  vi.stubEnv("CONTENU_GUIDES_H1_V1", undefined);
  vi.stubGlobal("fetch", reseau);
  routerGenerate.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each(TYPES)("H1 du modèle : %s", (type) => {
  it("éteint (absent, vide, 1, TRUE) : sortie identique, texte du H1 gardé", async () => {
    modele(H1_TITRE);
    const reference = await produire(type);
    expect(reference.bodyHtml).toMatch(TEXTE_H1_TITRE);
    expect(reference.bodyHtml).toContain("<em>temps</em>, chaque mois !");
    expect(reference.bodyHtml).not.toContain("<h2>  AUTOMATISATION");
    for (const v of ETEINTS) {
      vi.stubEnv("CONTENU_GUIDES_H1_V1", v);
      expect(await produire(type), String(v)).toEqual(reference);
    }
  });

  it("allumé, H1 égal au titre : retiré, le reste intact", async () => {
    modele("");
    const sansH1 = await produire(type);
    vi.stubEnv("CONTENU_GUIDES_H1_V1", "true");
    modele(H1_TITRE);
    const s = await produire(type);
    expect(s.bodyHtml).not.toMatch(TEXTE_H1_TITRE);
    expect(s.bodyText).toBe(sansH1.bodyText);
    expect(s.title).toBe(TITRE);
  });

  it("allumé, H1 différent : passé en h2 avec le même texte", async () => {
    vi.stubEnv("CONTENU_GUIDES_H1_V1", "true");
    modele(H1_AUTRE);
    const s = await produire(type);
    expect(s.bodyHtml).toContain('<h2 id="autre">Un tout autre intertitre</h2>');
    // La Q/R garde son unique H1, celui du gabarit.
    expect(s.bodyHtml.match(/<h1\b/g)?.length ?? 0).toBe(type === "qa_derived" ? 1 : 0);
  });
});

describe("qa_derived, H1 répétant la question", () => {
  it("allumé : retiré du corps de la réponse, le H1 du gabarit reste", async () => {
    vi.stubEnv("CONTENU_GUIDES_H1_V1", "true");
    modele("<h1>Automatisation comptable ?</h1>");
    const s = await produire("qa_derived");
    expect(s.bodyHtml).not.toContain("Automatisation comptable ?");
    expect(s.bodyHtml.match(/<h1\b/g)).toHaveLength(1);
  });
});

describe("guide_pilier : marqueur d'étape", () => {
  const titres = (html: string) =>
    [...html.matchAll(/<h2 id="etape-\d+"[^>]*>[^<]*<\/h2>/g)].map(String);

  it("éteint : la chaîne actuelle, sans marqueur", async () => {
    modele("");
    const reference = await produire("guide_pilier");
    expect(titres(reference.bodyHtml)).toEqual(
      Array.from(
        { length: 8 },
        (_, i) => `<h2 id="etape-${i + 1}">Étape ${i + 1} : Chapitre ${i + 1}</h2>`,
      ),
    );
    expect(reference.bodyHtml).not.toContain("etape-guide");
    for (const v of ETEINTS) {
      vi.stubEnv("CONTENU_GUIDES_H1_V1", v);
      expect(await produire("guide_pilier"), String(v)).toEqual(reference);
    }
  });

  it("allumé : 8 h2 marqués, marqueur gardé après assainissement, texte inchangé", async () => {
    modele("");
    const eteint = await produire("guide_pilier");
    vi.stubEnv("CONTENU_GUIDES_H1_V1", "true");
    const s = await produire("guide_pilier");
    const attendus = Array.from(
      { length: 8 },
      (_, i) =>
        `<h2 id="etape-${i + 1}" data-section="etape-guide">Étape ${i + 1} : Chapitre ${i + 1}</h2>`,
    );
    expect(titres(s.bodyHtml)).toEqual(attendus);
    expect(titres(sanitizeContentGenHtml(s.bodyHtml))).toEqual(attendus);
    expect(s.bodyText).toBe(eteint.bodyText);
  });
});
