/**
 * blog_from_rss : le lectorat écrit dans la consigne RÉELLEMENT transmise au modèle est borné à
 * TPE, PME ou « entreprise ». La base, le modèle, la recherche documentaire et le journal sont simulés.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { bannedPhrase: { findMany: vi.fn(async () => []) } },
}));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("../../shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
}));

import { blogFromRssGenerator } from "../blog-from-rss";
import type { GeneratorBaseInput } from "../types";

const entree = (targetAudienceSize: string | undefined) =>
  ({
    jobId: "job-test",
    contentType: "blog_from_rss",
    targetSearchIntent: "informational",
    ...(targetAudienceSize ? { targetAudienceSize } : {}),
    rssItemTitle: "Nouvelle règle européenne sur l'IA",
    rssItemLink: "https://www.example.org/actualite/regle-europeenne-ia",
  }) as unknown as GeneratorBaseInput;

beforeEach(() => {
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue({
    output: JSON.stringify({
      title: "Ce que change la règle européenne pour les PME",
      metaTitle: "IA en PME : ce que change la règle européenne",
      metaDescription: "Ce que change la règle européenne pour une petite entreprise.",
      slug: "regle-europeenne-pme",
      directAnswer: "La règle européenne change les obligations des entreprises.",
      bodyHtml: "<p>La règle européenne change les obligations des entreprises.</p>",
      faq: [],
      tags: [],
    }),
    costUsd: 0.001,
    tokensInput: 10,
    tokensOutput: 10,
  });
});

describe("blog_from_rss : lectorat transmis au modèle", () => {
  it.each([
    ["ETI", "entreprise"],
    ["PME", "PME"],
    ["TPE", "TPE"],
    [undefined, "entreprise"],
  ])("taille %s : la consigne dit « %s »", async (taille, attendu) => {
    await blogFromRssGenerator.generate(entree(taille));

    expect(routerGenerate).toHaveBeenCalled();
    // Chaque passe de la boucle qualité est vérifiée, pas seulement la première.
    for (const [requete] of routerGenerate.mock.calls) {
      const { systemPrompt, userPrompt } = requete as { systemPrompt: string; userPrompt: string };
      const lignes = userPrompt.split("\n").filter((l) => l.startsWith("Audience cible :"));
      expect(lignes).toEqual([`Audience cible : ${attendu}.`]);
      expect(`${systemPrompt}\n${userPrompt}`).not.toContain("Audience cible : ETI");
    }
  });
});
