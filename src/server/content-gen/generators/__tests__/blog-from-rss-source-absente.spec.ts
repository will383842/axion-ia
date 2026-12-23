/**
 * C28 — une actualité sans lien source est tracée et marquée (`sourceActualiteAbsente`), forcée en
 * tier_3 (non indexée) ; le worker la compte « 0 source » pour la porte de complétude, qui ne la
 * RETIENT que si CONTENT_QUALITY_GATE_ENABLED === "true" (sinon elle journalise seulement).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));

vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("../../shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
}));

import { mots } from "../../porte-qualite/__tests__/fixtures";
import { compterSourcesPourPorte } from "../../quality/compter-sources";
import { validateDataQuality } from "../../quality/data-quality-gate";
import { blogFromRssGenerator } from "../blog-from-rss";
import type { GeneratorBaseInput } from "../types";

const entree = (rssItemLink?: string) =>
  ({
    jobId: "job-test",
    contentType: "blog_from_rss",
    targetSearchIntent: "informational",
    targetAudienceSize: "PME",
    rssItemTitle: "Nouvelle règle européenne sur l'IA",
    ...(rssItemLink ? { rssItemLink } : {}),
  }) as unknown as GeneratorBaseInput;

const APPORT =
  "<p>Exemple type : une PME de 30 salariés prépare une charte d'usage de l'IA et gagne 6 heures par semaine.</p>";
const corps = [
  `<p>${mots(30)}</p>`,
  `<h2>Ce que dit la règle</h2><p>${mots(110)}</p>`,
  `<h2>Ce que ça change pour vous</h2><p>${mots(110)}</p>${APPORT}`,
  `<h2>Notre recommandation</h2><p>${mots(110)}</p>`,
  `<h2>Ce que ça change pour votre organisation</h2><p>${mots(60)}</p>`,
].join("\n");

beforeEach(() => {
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue({
    output: JSON.stringify({
      title: "Ce que change la règle européenne pour les PME",
      metaTitle: "IA en PME : ce que change la règle européenne",
      metaDescription:
        "Ce que change la nouvelle règle européenne pour une PME : les obligations, les délais et les premiers gestes à adopter dès ce trimestre.",
      slug: "regle-europeenne-pme",
      directAnswer: mots(48),
      bodyHtml: corps,
      faq: Array.from({ length: 6 }, (_, i) => ({ q: `Question ${i + 1} ?`, a: mots(30) })),
      tags: ["ia", "pme"],
      keyTakeaway: "Préparez une charte d'usage avant la date limite.",
      expertTake: "Commencez petit.",
    }),
    costUsd: 0.001,
    tokensInput: 10,
    tokensOutput: 10,
  });
});

describe("blog_from_rss sans rssItemLink", () => {
  it("marque la sortie et force tier_3", async () => {
    const sortie = await blogFromRssGenerator.generate(entree(undefined));
    expect(sortie.sourceActualiteAbsente).toBe(true);
    expect(sortie.indexationTier).toBe("tier_3_noindex_nofollow");
  });

  it("une actualité sans lien source reste sans marque 'absente' quand le lien est là", async () => {
    const sortie = await blogFromRssGenerator.generate(
      entree("https://www.example.org/actualite/regle-europeenne-ia"),
    );
    expect(sortie.sourceActualiteAbsente).toBeUndefined();
  });
});

describe("comptage des sources pour la porte de complétude", () => {
  it("0 pour une actualité sans lien source, même si le corps cite un lien du catalogue", () => {
    const html = '<p><a href="https://www.legifrance.gouv.fr/">Légifrance</a></p>';
    expect(compterSourcesPourPorte(true, html, false)).toBe(0);
    expect(compterSourcesPourPorte(true, html, true)).toBe(0);
  });

  it("la porte la déclare incomplète à 0 source", () => {
    const r = validateDataQuality({
      contentType: "blog_from_rss",
      keyTakeaway: null,
      expertQuote: null,
      faqJson: [],
      directAnswer: null,
      citationCount: compterSourcesPourPorte(true, "", false),
    });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(" ")).toContain("citations externes insuffisantes (0/2)");
  });
});
