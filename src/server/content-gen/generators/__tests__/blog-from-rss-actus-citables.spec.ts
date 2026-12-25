/**
 * GEO-C (#4477, C66) — actualités citables : la date est dans le prompt, la source se nomme et se lie,
 * une source absente est une note de forme (jamais une réécriture ni un refus).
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
import { blogFromRssGenerator, formaterDateFr, SYSTEM_PROMPT_BASE } from "../blog-from-rss";
import type { GeneratorBaseInput } from "../types";

const entree = () =>
  ({
    jobId: "job-test",
    contentType: "blog_from_rss",
    targetSearchIntent: "informational",
    targetAudienceSize: "PME",
    rssItemTitle: "Nouvelle règle européenne sur l'IA",
    rssSourceName: "Journal Exemple",
    rssItemLink: "https://www.example.org/actualite/regle",
    rssItemPublishedAt: "2026-03-05T08:30:00.000Z",
    rssItemSummary: "Résumé court de la source.",
  }) as unknown as GeneratorBaseInput;

const corpsAvec = (intro: string) =>
  [
    `<p>${intro}</p>`,
    `<h2>Ce que dit la règle</h2><p>${mots(110)}</p>`,
    `<h2>Ce que ça change pour vous</h2><p>${mots(110)}</p><p>Exemple type : une PME de 30 salariés prépare une charte d'usage de l'IA et gagne 6 heures par semaine.</p>`,
    `<h2>Notre recommandation</h2><p>${mots(110)}</p>`,
    `<h2>Ce que ça change pour votre organisation</h2><p>${mots(60)}</p>`,
  ].join("\n");

const sortie = (bodyHtml: string) => ({
  output: JSON.stringify({
    title: "Ce que change la règle européenne pour les PME",
    metaTitle: "IA en PME : ce que change la règle européenne",
    metaDescription:
      "Ce que change la nouvelle règle européenne pour une PME : les obligations, les délais et les premiers gestes à adopter dès ce trimestre.",
    slug: "regle-europeenne-pme",
    directAnswer: mots(48),
    bodyHtml,
    faq: Array.from({ length: 5 }, (_, i) => ({ q: `Question ${i + 1} ?`, a: mots(45) })),
    tags: ["ia"],
    keyTakeaway: "Préparez une charte.",
    expertTake: "Commencez petit.",
  }),
  costUsd: 0.001,
  tokensInput: 10,
  tokensOutput: 10,
});

beforeEach(() => routerGenerate.mockReset());

describe("GEO-C actualités citables", () => {
  it("formate la date en jour mois année", () => {
    expect(formaterDateFr("2026-03-05T08:30:00.000Z")).toBe("5 mars 2026");
    expect(formaterDateFr("nimporte quoi")).toBe("");
    expect(formaterDateFr(undefined)).toBe("");
  });

  it("le prompt porte la date, la source et son lien", async () => {
    routerGenerate.mockResolvedValue(sortie(corpsAvec(mots(30))));
    await blogFromRssGenerator.generate(entree());
    const appel = routerGenerate.mock.calls[0]?.[0] as { userPrompt: string };
    expect(appel.userPrompt).toContain("5 mars 2026");
    expect(appel.userPrompt).toContain("Journal Exemple");
    expect(appel.userPrompt).toContain("https://www.example.org/actualite/regle");
    expect(appel.userPrompt).not.toContain("NE PAS mentionner");
  });

  it("source nommée = acceptée, sans réécriture", async () => {
    routerGenerate.mockResolvedValue(
      sortie(corpsAvec(`Le 5 mars 2026, Journal Exemple a publié une règle. ${mots(20)}`)),
    );
    const r = await blogFromRssGenerator.generate(entree());
    expect(r.indexationTier).toBeDefined();
    expect(routerGenerate.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("source absente = note de forme : aucun relais de consigne « source interdite » ni refus", async () => {
    routerGenerate.mockResolvedValue(sortie(corpsAvec(mots(30))));
    const r = await blogFromRssGenerator.generate(entree());
    expect(r.bodyHtml).toBeTruthy();
    for (const appel of routerGenerate.mock.calls) {
      expect((appel[0] as { userPrompt: string }).userPrompt).not.toContain("interdit");
    }
  });

  it("la consigne garde le garde-fou anti-reprise", () => {
    expect(SYSTEM_PROMPT_BASE).toContain("Jaccard");
    expect(SYSTEM_PROMPT_BASE).toContain("Tu ne recopies aucune phrase de la source");
  });
});
