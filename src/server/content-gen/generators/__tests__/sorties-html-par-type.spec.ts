import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("../../shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { bannedPhrase: { findMany: vi.fn(async () => []) } } }));
import { getGenerator } from "../index";
import { compterLignesTableau } from "../comparison-tableau";
import { enrichOutputWithNewsArticleJsonLd } from "../blog-from-rss";
import { sanitizeContentGenHtml } from "../../shared/html-sanitizer";
import type { GeneratorBaseInput } from "../types";
import { FAQ, H2, MOT_CLE, SECTION_GUIDE, SORTIE_MODELE } from "./_sortie-modele-figee";
const rep = (output: string) => ({
  output,
  model: "m",
  costUsd: 0.001,
  tokensInput: 1,
  tokensOutput: 1,
  citations: [],
});
const produire = (type: string, extra: object = {}) =>
  getGenerator(type as never).generate({
    jobId: "job-l604",
    contentType: type,
    targetSearchIntent: "informational",
    targetAudienceSize: "PME",
    primaryKeyword: MOT_CLE,
    ...extra,
  } as unknown as GeneratorBaseInput);
const h2 = (html: string) => [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1]);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T08:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("CONTENT_PORTE_QUALITE", "false");
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue(rep(JSON.stringify(SORTIE_MODELE)));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("guide_pilier", () => {
  const plan = (n: number) => ({
    ...SORTIE_MODELE,
    sections: Array.from({ length: n }, (_, i) => ({
      position: i + 1,
      title: `Chapitre ${i + 1}`,
      brief: "b",
    })),
  });
  const modele = (n: number, echec?: number) => {
    let s = 0;
    routerGenerate.mockImplementation(async (r: { responseFormatJson?: boolean }) => {
      if (r.responseFormatJson) return rep(JSON.stringify(plan(n)));
      s += 1;
      if (s === echec) throw new Error("panne simulée");
      return rep(SECTION_GUIDE);
    });
  };
  it("assemble un h2 numéroté et ancré par section, dans l'ordre", async () => {
    modele(8);
    const s = await produire("guide_pilier");
    expect(
      [...s.bodyHtml.matchAll(/<h2 id="etape-(\d+)">Étape (\d+) : ([^<]+)<\/h2>/g)].map((m) =>
        m.slice(1),
      ),
    ).toEqual(Array.from({ length: 8 }, (_, i) => [`${i + 1}`, `${i + 1}`, `Chapitre ${i + 1}`]));
    expect(sanitizeContentGenHtml(s.bodyHtml)).toContain('<h2 id="etape-1">');
    expect(s.faqJson).toEqual({ outline: plan(8).sections, sectionFailures: 0, faq: FAQ });
    expect(routerGenerate).toHaveBeenCalledTimes(9);
  });
  it("moins de 6 sections : refus ; plus de 15 : 15 gardées", async () => {
    modele(5);
    await expect(produire("guide_pilier")).rejects.toThrow(/min 6/);
    modele(17);
    expect(h2((await produire("guide_pilier")).bodyHtml)).toHaveLength(15);
  });
  it("une section en panne : le guide sort, marqué, en tier_3, sans texte de remplacement visible", async () => {
    modele(8, 3);
    const s = await produire("guide_pilier");
    expect((s.faqJson as { sectionFailures: number }).sectionFailures).toBe(1);
    expect(s.indexationTier).toBe("tier_3_noindex_nofollow");
    expect(h2(s.bodyHtml)).toHaveLength(8);
    expect(s.bodyText).not.toMatch(/indisponible|erreur|placeholder/i);
  });
});
describe("qa_derived", () => {
  it("structure de la page et JSON-LD", async () => {
    const s = await produire("qa_derived");
    expect(s.bodyHtml).toMatch(
      /^<h1 class="faq-title" id="axion-faq-title">automatisation comptable<\/h1>\n<div class="faq-answer direct-answer" data-aeo="answer">/,
    );
    expect(s.bodyHtml).toContain(
      `<p class="tldr-answer" data-aeo="tldr">${SORTIE_MODELE.directAnswer}</p>`,
    );
    expect(s.bodyHtml).toContain('<section class="related-qa" data-aeo="related-faq">');
    expect(
      s.bodyHtml.match(
        /<div class="faq-item" itemscope itemtype="https:\/\/schema\.org\/Question">/g,
      ),
    ).toHaveLength(6);
    const blocs = [
      ...s.bodyHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ];
    expect(blocs).toHaveLength(1);
    const ld = JSON.parse(blocs[0]![1]!);
    expect(ld).toMatchObject({
      "@context": "https://schema.org",
      "@type": "WebPage",
      url: "https://axion-ia.com/fr/faq/automatisation-comptable",
      datePublished: "2026-12-25T08:00:00.000Z",
      mainEntity: { "@type": "Question", name: MOT_CLE, acceptedAnswer: { "@type": "Answer" } },
    });
    expect(ld.mainEntity.acceptedAnswer.text).not.toMatch(/<|piege/);
    expect(JSON.stringify(ld)).not.toContain('"QAPage"');
    expect(s.bodyText).not.toContain("schema.org");
    const servi = sanitizeContentGenHtml(s.bodyHtml);
    expect(servi).not.toMatch(/<script|<h1/);
    expect(servi).toContain('data-aeo="related-faq"');
    expect(servi).toContain('data-aeo="tldr"');
  });
  it("8 questions au plus ; sans question, pas de section vide", async () => {
    routerGenerate.mockResolvedValue(
      rep(JSON.stringify({ ...SORTIE_MODELE, relatedFaq: [...FAQ, ...FAQ] })),
    );
    expect((await produire("qa_derived")).faq).toHaveLength(8);
    routerGenerate.mockResolvedValue(rep(JSON.stringify({ ...SORTIE_MODELE, relatedFaq: [] })));
    expect((await produire("qa_derived")).bodyHtml).not.toContain("related-qa");
  });
});
describe("blog_from_rss", () => {
  it("les h2 du modèle puis « Sources », source de l'actualité en premier", async () => {
    const s = await produire("blog_from_rss", {
      rssSourceName: "Journal Exemple",
      rssItemTitle: "Une actualité",
      rssItemLink: "https://www.example.org/actualite",
    });
    expect(h2(s.bodyHtml)).toEqual([...H2, "Sources"]);
    expect(s.bodyHtml).toMatch(
      /<section id="sources-axion"><h2>Sources<\/h2><ul><li><a href="https:\/\/www\.example\.org\/actualite" target="_blank" rel="noopener noreferrer">Journal Exemple<\/a><\/li>/,
    );
    expect(s.bodyHtml.match(/id="sources-axion"/g)).toHaveLength(1);
  });
  it("NewsArticle construit à partir de la sortie", () => {
    const ld = enrichOutputWithNewsArticleJsonLd({
      title: SORTIE_MODELE.title,
      metaDescription: SORTIE_MODELE.metaDescription,
      slug: SORTIE_MODELE.slug,
      publishedAt: "2026-12-25T08:00:00.000Z",
      rssSourceUrl: "https://www.example.org/actualite",
      rssSourceName: "Journal Exemple",
      wordCount: 400,
    }) as { mainEntityOfPage: { "@id": string }; isBasedOn: unknown };
    expect(ld).toMatchObject({
      "@type": "NewsArticle",
      headline: SORTIE_MODELE.title,
      datePublished: "2026-12-25T08:00:00.000Z",
      dateModified: "2026-12-25T08:00:00.000Z",
      wordCount: 400,
    });
    expect(ld.mainEntityOfPage["@id"]).toBe(
      "https://axion-ia.com/fr/actualites/automatisation-comptable",
    );
    expect(JSON.stringify(ld.isBasedOn)).toContain("https://www.example.org/actualite");
    expect(ld).not.toHaveProperty("dateline");
  });
});
describe("comparison", () => {
  it("garde le tableau de 4 lignes ; sans tableau suffisant, refuse", async () => {
    expect(compterLignesTableau((await produire("comparison")).bodyHtml)).toBe(4);
    const avec = (html: string) => rep(JSON.stringify({ ...SORTIE_MODELE, bodyHtml: html }));
    routerGenerate.mockResolvedValue(
      avec(SORTIE_MODELE.bodyHtml.replace(/<table>[\s\S]*<\/table>/, "")),
    );
    await expect(produire("comparison")).rejects.toThrow(/comparatif absent/);
    routerGenerate.mockResolvedValue(
      avec(SORTIE_MODELE.bodyHtml.replace(/<tr><td>Option [34][\s\S]*?<\/tr>/g, "")),
    );
    await expect(produire("comparison")).rejects.toThrow(/moins de 3 lignes/);
  });
});
