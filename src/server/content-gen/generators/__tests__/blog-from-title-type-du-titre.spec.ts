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
