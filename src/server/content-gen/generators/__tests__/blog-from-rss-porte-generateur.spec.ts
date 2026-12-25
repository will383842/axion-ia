/**
 * blog_from_rss : la sortie passe la porte qualité À LA SOURCE (metaTitle, Markdown, réponse sous le H1,
 * apports). Le modèle est simulé ; tout le reste du générateur tourne pour de bon.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));

vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("../../shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
}));

import { evaluerTexteABlanc } from "../../porte-qualite/a-blanc";
import { mots } from "../../porte-qualite/__tests__/fixtures";
import { REGLAGES_PAR_DEFAUT } from "../../porte-qualite/reglages";
import { blogFromRssGenerator } from "../blog-from-rss";
import type { GeneratorBaseInput } from "../types";

const input = {
  jobId: "job-test",
  contentType: "blog_from_rss",
  targetSearchIntent: "informational",
  targetAudienceSize: "PME",
  rssItemTitle: "Nouvelle règle européenne sur l'IA",
  rssItemLink: "https://www.example.org/actualite/regle-europeenne-ia",
} as unknown as GeneratorBaseInput;

const META_DESC =
  "Ce que change la nouvelle règle européenne pour une PME : les obligations, les délais et les premiers gestes à adopter dès ce trimestre.";
const APPORT_A =
  "<p>Exemple type : une PME de 30 salariés prépare une charte d'usage de l'IA et gagne 6 heures par semaine.</p>";
const APPORT_C = `<p>${mots(20)} Le code du travail impose à l'employeur de consulter le CSE avant d'introduire un outil de ce type dans l'organisation du travail.</p>`;

function corps(premier: string, apports: string): string {
  return [
    premier,
    `<h2>Ce que dit la règle</h2><p>${mots(110)}</p>`,
    `<h2>Ce que ça change pour vous</h2><p>${mots(110)}</p>${apports}`,
    `<h2>Notre recommandation</h2><p>${mots(110)} <a href="https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006900000">Légifrance</a></p>`,
    `<h2>Ce que ça change pour votre organisation</h2><p>${mots(60)}</p>`,
  ].join("\n");
}

function reponseModele(surcharge: Record<string, unknown>) {
  const sortie = {
    title: "Ce que change la règle européenne pour les PME",
    metaTitle: "IA en PME : ce que change la règle européenne",
    metaDescription: META_DESC,
    slug: "regle-europeenne-pme",
    directAnswer: mots(48),
    bodyHtml: corps(`<p>${mots(30)}</p>`, APPORT_A + APPORT_C),
    faq: Array.from({ length: 6 }, (_, i) => ({ q: `Question ${i + 1} ?`, a: mots(30) })),
    tags: ["ia", "pme"],
    keyTakeaway: "Préparez une charte d'usage avant la date limite.",
    expertTake: "Commencez petit.",
    ...surcharge,
  };
  return { output: JSON.stringify(sortie), costUsd: 0.001, tokensInput: 10, tokensOutput: 10 };
}

const base = {
  contentType: "blog_from_rss",
  entreeJob: null,
  catalogue: [],
  reglages: REGLAGES_PAR_DEFAUT,
  maintenant: new Date("2026-12-21T10:00:00Z"),
  env: {},
};

beforeEach(() => {
  delete process.env["CONTENT_GEN_BLOG_CLAUDE"];
  process.env.CONTENT_PORTE_QUALITE = "true";
  routerGenerate.mockReset();
});
afterEach(() => {
  delete process.env.CONTENT_PORTE_QUALITE;
});

describe("blog_from_rss : drapeau éteint = générateur d'avant", () => {
  it("aucune consigne ajoutée, aucune retouche, pas de passe de plus faute d'apports", async () => {
    delete process.env.CONTENT_PORTE_QUALITE;
    const metaTitle = "**IA en PME : ce que change la règle UE**";
    routerGenerate.mockResolvedValue(
      reponseModele({ metaTitle, bodyHtml: corps(`<p>${mots(30)}</p>`, "") }),
    );
    const sortie = await blogFromRssGenerator.generate(input);
    expect(routerGenerate).toHaveBeenCalledTimes(1);
    const req = routerGenerate.mock.calls[0]![0] as { userPrompt: string };
    expect(req.userPrompt).not.toContain("## Apports originaux");
    expect(req.userPrompt).not.toContain("Aucun Markdown");
    expect(sortie.metaTitle).toBe(metaTitle);
  });
});

describe("blog_from_rss : sortie conforme à la porte à la source", () => {
  it("metaTitle valide avec ** et corps qui commence par « En bref » : corrigés, ni B07, ni B11, ni B11c", async () => {
    routerGenerate.mockResolvedValue(
      reponseModele({
        metaTitle: "**IA en PME : ce que change la règle de l'UE**",
        bodyHtml: corps("<p>En bref</p>", APPORT_A + APPORT_C),
      }),
    );
    const sortie = await blogFromRssGenerator.generate(input);

    expect(sortie.metaTitle).toBe("IA en PME : ce que change la règle de l'UE");
    const premier = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(sortie.bodyHtml);
    expect(sortie.bodyHtml.trimStart().startsWith("<p>")).toBe(true);
    expect((premier?.[1] ?? "").split(/\s+/).length).toBeGreaterThanOrEqual(20);

    const { echecs } = evaluerTexteABlanc({
      ...base,
      sortie: sortie as unknown as Record<string, unknown>,
    });
    const ids = echecs.map((e) => e.id);
    expect(ids).not.toContain("B07");
    expect(ids).not.toContain("B11");
    expect(ids).not.toContain("B11c");
  });

  it("metaTitle de 58 car. : jamais coupé, Markdown retiré ; B11 le note sans bloquer (C46)", async () => {
    const long = "IA générative : ce que change la nouvelle règle européenne";
    routerGenerate.mockResolvedValue(
      reponseModele({
        metaTitle: `**${long}**`,
        bodyHtml: corps("<p>En bref</p>", APPORT_A + APPORT_C),
      }),
    );
    const sortie = await blogFromRssGenerator.generate(input);
    expect(sortie.metaTitle).toBe(long);
    const { echecs } = evaluerTexteABlanc({
      ...base,
      sortie: sortie as unknown as Record<string, unknown>,
    });
    // C46 (ordre du 21/12) : une longueur de metaTitle est notée, jamais bloquante.
    expect(echecs.map((e) => e.id)).not.toContain("B11");
  });

  it("aucun apport aux deux passes : la 2e passe le demande, coût et nombre de passes inchangés", async () => {
    routerGenerate.mockResolvedValue(reponseModele({ bodyHtml: corps(`<p>${mots(30)}</p>`, "") }));
    await blogFromRssGenerator.generate(input);
    expect(routerGenerate).toHaveBeenCalledTimes(2);
    const prompt2 = routerGenerate.mock.calls[1]![0].userPrompt as string;
    expect(prompt2).toContain("apports originaux insuffisants");
    expect(prompt2).toContain("Exemple type");
  });

  it("le prompt utilisateur porte la consigne d'apports et la réponse sous le titre ; le système n'en porte pas", async () => {
    routerGenerate.mockResolvedValue(reponseModele({}));
    await blogFromRssGenerator.generate(input);
    const req = routerGenerate.mock.calls[0]![0] as { userPrompt: string; systemPrompt: string };
    expect(req.userPrompt).toContain("## Apports originaux");
    expect(req.userPrompt).toContain("Aucun Markdown");
    expect(req.systemPrompt).not.toContain("## Apports originaux");
  });
});
