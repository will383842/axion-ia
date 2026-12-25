/**
 * C23 : le prompt du PLAN de blog-article porte le bloc des situations du catalogue seulement si
 * `CONTENU_GUIDE_CONVICTION_V1` ET `CONTENU_SITUATIONS_V1` valent « true ».
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));

vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));

import { MARQUEUR_SITUATIONS } from "../../../realisations-concretes/selection";
import { blogArticleGenerator } from "../blog-article";
import type { GeneratorBaseInput } from "../types";

const INPUT = {
  jobId: "job-test",
  contentType: "blog_article",
  targetSearchIntent: "informational",
  targetAudienceSize: "PME",
  primaryKeyword: "relancer les impayés clients",
} as unknown as GeneratorBaseInput;

async function promptDuPlan(env: Record<string, string>): Promise<string> {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  routerGenerate.mockResolvedValue({
    output: "pas du json",
    costUsd: 0,
    tokensInput: 1,
    tokensOutput: 1,
  });
  await expect(blogArticleGenerator.generate(INPUT)).rejects.toThrow();
  return JSON.stringify(routerGenerate.mock.calls[0]);
}

beforeEach(() => routerGenerate.mockReset());
afterEach(() => vi.unstubAllEnvs());

describe("blog-article : situations du catalogue dans le plan", () => {
  it("les deux interrupteurs allumés : le prompt du plan contient MARQUEUR_SITUATIONS", async () => {
    const p = await promptDuPlan({
      CONTENU_GUIDE_CONVICTION_V1: "true",
      CONTENU_SITUATIONS_V1: "true",
    });
    expect(p).toContain(MARQUEUR_SITUATIONS);
  });

  it("CONTENU_SITUATIONS_V1 éteint : aucune situation", async () => {
    const p = await promptDuPlan({
      CONTENU_GUIDE_CONVICTION_V1: "true",
      CONTENU_SITUATIONS_V1: "false",
    });
    expect(p).not.toContain(MARQUEUR_SITUATIONS);
  });
});
