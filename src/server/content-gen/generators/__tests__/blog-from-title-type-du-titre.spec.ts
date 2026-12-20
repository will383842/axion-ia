/** F145 : le modèle du titre ajoute la forme au prompt ; sans lui, le prompt est inchangé. */
import { describe, expect, it, vi } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { blogFromTitleGenerator } from "../blog-from-title";
import { consigneFormePlan } from "../../plan-365/type-du-titre";
import type { GeneratorBaseInput } from "../types";

const BASE = {
  jobId: "job-test",
  contentType: "blog_from_title",
  targetSearchIntent: "informational",
  targetAudienceSize: "PME",
  primaryKeyword: "automatisation comptable",
} as unknown as GeneratorBaseInput;

async function promptsPlan(input: GeneratorBaseInput): Promise<string[]> {
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue({ output: "{}", costUsd: 0, tokensInput: 1, tokensOutput: 1 });
  await blogFromTitleGenerator.generate(input).catch(() => undefined);
  return routerGenerate.mock.calls
    .map(([req]) => String(req.userPrompt))
    .filter((p) => p.startsWith("Prépare le PLAN"));
}

describe("blog-from-title × type du titre", () => {
  it("comparatif : le prompt du plan porte la forme comparatif, avant « Output attendu »", async () => {
    const [p] = await promptsPlan({ ...BASE, modeleTitre: "comparatif" });
    expect(p).toContain(consigneFormePlan("comparatif"));
    expect(p!.indexOf(consigneFormePlan("comparatif"))).toBeLessThan(
      p!.indexOf("## Output attendu"),
    );
  });

  it("sans modeleTitre (ou inconnu) : prompt identique à l'octet", async () => {
    const sans = await promptsPlan(BASE);
    expect(sans.length).toBeGreaterThan(0);
    expect(await promptsPlan({ ...BASE })).toEqual(sans);
    expect(await promptsPlan({ ...BASE, modeleTitre: "inconnu" })).toEqual(sans);
    for (const p of sans) expect(p).not.toContain("Forme imposée par le type du titre");
    for (const p of sans) expect(p).toContain("\n## Output attendu (JSON)\n{ title,");
  });
});

describe("blog-from-title × type du titre : consigne de forme par tranche", () => {
  const PLAN = JSON.stringify({
    title: "Titre",
    metaTitle: "Titre",
    metaDescription: "d",
    outline: Array.from({ length: 8 }, (_, i) => ({
      h2: `Section ${i + 1}`,
      brief: `brief ${i + 1}`,
    })),
  });

  async function promptsCorps(input: GeneratorBaseInput): Promise<string[]> {
    routerGenerate.mockReset();
    routerGenerate.mockImplementation(async (req: { userPrompt: string }) => ({
      output: req.userPrompt.startsWith("Prépare le PLAN") ? PLAN : '{"bodyHtml":"<h2>x</h2>"}',
      costUsd: 0,
      tokensInput: 1,
      tokensOutput: 1,
    }));
    await blogFromTitleGenerator.generate(input).catch(() => undefined);
    return routerGenerate.mock.calls
      .map(([req]) => String(req.userPrompt))
      .filter((p) => p.startsWith("Rédige le CORPS"))
      .slice(0, 2);
  }
  /** Bloc de forme seul : les autres consignes du prompt citent aussi <table>. */
  const forme = (t: string | undefined) => {
    const i = (t ?? "").indexOf("## Forme imposée");
    return i < 0 ? "" : t!.slice(i, t!.indexOf("## Output attendu"));
  };
  const compte = (t: string, motif: string) => t.split(motif).length - 1;

  it("comparatif : un seul <table> demandé sur les deux tranches (la dernière)", async () => {
    const [t1, t2] = await promptsCorps({ ...BASE, modeleTitre: "comparatif" });
    expect(t1).toBeDefined();
    expect(t2).toBeDefined();
    expect(forme(t1)).not.toContain("<table");
    expect(forme(t2)).toContain("<table");
    expect(compte(forme(t1) + forme(t2), "<table")).toBe(1);
    expect(t1).toContain("ne répète ni l'ouverture ni le tableau");
  });

  it("guide : un seul <ol> demandé (tranche 1), la suite reçoit la version courte", async () => {
    const [t1, t2] = await promptsCorps({ ...BASE, modeleTitre: "guide" });
    expect(compte(forme(t1) + forme(t2), "<ol")).toBe(1);
    expect(forme(t1)).toContain("<ol");
    expect(t2).toContain("ne répète ni l'ouverture");
  });

  it("définition : l'ouverture n'est demandée qu'en tranche 1", async () => {
    const [t1, t2] = await promptsCorps({ ...BASE, modeleTitre: "definition" });
    expect(forme(t1)).toContain("Ouvre sur la définition");
    expect(forme(t2)).not.toContain("Ouvre sur la définition");
  });

  it("sans type : aucune consigne de forme, prompts de tranche identiques à l'octet entre deux appels", async () => {
    const a = await promptsCorps(BASE);
    for (const p of a) expect(p).not.toContain("Forme imposée");
    expect(await promptsCorps({ ...BASE, modeleTitre: "inconnu" })).toEqual(a);
  });
});
