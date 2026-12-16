import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import {
  MARGE_JETONS_CLAUDE,
  MAX_TOKENS_EXPANSION_CLAUDE,
  MAX_TOKENS_PLAN_CLAUDE,
  maxTokensChemin,
} from "./blog-claude-budgets";
import { computeCost } from "./anthropic";
import {
  PLAFOND_COUT_RELANCE_USD,
  PLAFOND_JETONS_RELANCE_CLAUDE as PLAFOND_JETONS_RELANCE,
} from "../shared/relance-sortie";

describe("maxTokensChemin", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("Claude éteint : valeur historique (ou surcharge), inchangée", () => {
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "false");
    expect(maxTokensChemin("blog_article", 2600, 12_000)).toBe(2600);
    expect(maxTokensChemin("blog_article", 5000, 16_000, 4000)).toBe(4000);
  });

  it("Claude allumé : la marge Claude, jamais sous elle même avec une surcharge", () => {
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
    expect(maxTokensChemin("blog_article", 2600, 12_000)).toBe(12_000);
    expect(maxTokensChemin("blog_article", 5000, 16_000, 5000)).toBe(16_000);
    expect(maxTokensChemin("blog_article", 5000, 16_000, 30_000)).toBe(30_000);
  });

  it("le plan de blog garde ≥ 7000 jetons et ≥ 2,5 × la taille d'un plan (≈ 2600)", () => {
    expect(MAX_TOKENS_PLAN_CLAUDE).toBeGreaterThanOrEqual(7000);
    expect(MAX_TOKENS_PLAN_CLAUDE).toBeGreaterThanOrEqual(2600 * MARGE_JETONS_CLAUDE);
  });

  it("les plafonds de coût restent cohérents avec ces tailles", () => {
    // Le pire cas d'un appel (sortie pleine) reste sous le plafond de relance cumulé,
    // et la relance (+50 %) tient dans le plafond de jetons.
    const coutMax = (jetons: number) => computeCost("claude-sonnet-5-5", 0, jetons, 0, 0);
    expect(coutMax(MAX_TOKENS_PLAN_CLAUDE) + coutMax(PLAFOND_JETONS_RELANCE)).toBeLessThan(
      PLAFOND_COUT_RELANCE_USD,
    );
    expect(Math.ceil(MAX_TOKENS_PLAN_CLAUDE * 1.5)).toBeLessThanOrEqual(PLAFOND_JETONS_RELANCE);
    expect(Math.ceil(MAX_TOKENS_EXPANSION_CLAUDE * 1.5)).toBeLessThanOrEqual(
      PLAFOND_JETONS_RELANCE,
    );
  });
});
