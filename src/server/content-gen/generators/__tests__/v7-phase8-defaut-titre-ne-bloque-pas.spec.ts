/**
 * Règle de titre unique : un défaut de titre (H1 ou metaTitle) ne rend jamais la génération
 * impossible. Si les trois essais portent un défaut, la dernière sortie est RENDUE (la porte B11
 * la retiendra avec un motif lisible) ; aucune exception « aucun output valide ».
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const generate = vi.hoisted(() => vi.fn());
vi.mock("../../providers/provider-router", () => ({ generate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn().mockResolvedValue([]) }));
vi.mock("../../quality", () => ({
  runMultiJudge: vi
    .fn()
    .mockResolvedValue({ consensusScore: 80, tieBreakerUsed: false, variance: 0 }),
  scanWithOriginalityAi: vi.fn().mockResolvedValue({ costUsd: 0, fallback: true }),
  passesOriginalityGate: vi.fn().mockReturnValue({ passed: true, reason: null }),
}));
vi.mock("../../quality/doctrine-check", () => ({
  checkDoctrine: vi.fn().mockResolvedValue({ passed: true, blockingViolations: [] }),
}));
vi.mock("../../lib/couts-tiers", () => ({ inscrireCoutOriginality: vi.fn() }));

import { runV7Phase8Pipeline, type V7Phase8GeneratorConfig } from "../v7-phase8-shared";

const mots = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
const reponse = (metaTitle: string, title: string) => ({
  output: JSON.stringify({
    title,
    metaTitle,
    metaDescription: `${"Une description complète et utile pour le lecteur ".repeat(3).slice(0, 150).trim()}.`,
    slug: "guide-test",
    directAnswer: `${mots(50)}.`,
    bodyHtml: `<h2>Titre</h2><p>${mots(300)}</p>`,
    faq: [],
    tags: ["ia"],
  }),
  costUsd: 0.01,
  tokensInput: 10,
  tokensOutput: 10,
});

const config: V7Phase8GeneratorConfig = {
  contentTypeSlug: "vs_comparator",
  humanLabel: "Comparatif",
  systemPromptOverride: "système",
  userPromptFocusSection: "",
  recommendedCtaHref: "/appel",
  recommendedCtaLabel: "Appel",
};

describe("v7-phase8 : un défaut de titre ne lève jamais", () => {
  beforeEach(() => generate.mockReset());

  it("3 essais avec défaut de titre : la dernière sortie est rendue", async () => {
    generate.mockResolvedValue(reponse("Trop court", "H1 trop court"));
    const sortie = await runV7Phase8Pipeline(
      { jobId: "j1", contentType: "vs_comparator", targetSearchIntent: "informational" } as never,
      config,
    );
    expect(sortie.metaTitle).toBe("Trop court");
    expect(sortie.title).toBe("H1 trop court");
    // Une passe de correction par essai, bornée par le maximum d'itérations.
    expect(generate.mock.calls.length).toBeLessThanOrEqual(3 * 3);
  });

  it("le défaut est rendu au modèle à la passe suivante", async () => {
    generate.mockResolvedValue(reponse("Trop court", "H1 trop court"));
    await runV7Phase8Pipeline(
      { jobId: "j1", contentType: "vs_comparator", targetSearchIntent: "informational" } as never,
      config,
    );
    const prompts = generate.mock.calls.map((c) => String(c[0].userPrompt));
    expect(prompts.some((p) => p.includes("titres à corriger"))).toBe(true);
  });
});
