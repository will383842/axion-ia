/** P-sitemap-8 : une adresse de la liste d'exclusion sort du plan ; interrupteur éteint, rien ne change. */
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ lu: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenConfig: { findUnique: m.lu } } }));

import sitemap from "@/app/sitemap";
import { cheminsExclusDuPlan } from "@/lib/seo/plans-exclusions";

afterEach(() => vi.unstubAllEnvs());

const chemins = async () =>
  (await sitemap({ id: Promise.resolve("help") })).map((e) => new URL(e.url).pathname);

describe("liste d'exclusion des plans", { timeout: 60_000 }, () => {
  it("éteint : la liste n'est même pas lue", async () => {
    m.lu.mockClear();
    expect((await cheminsExclusDuPlan({})).size).toBe(0);
    expect(m.lu).not.toHaveBeenCalled();
  });

  it("allumé : l'adresse listée sort du plan, les autres restent", async () => {
    const avant = await chemins();
    const retiree = avant[0]!;
    m.lu.mockResolvedValue({ value: { exclus: { [retiree]: { motif: "erreur_404" } } } });
    vi.stubEnv("SEO_PLANS_CORRECTION_AUTO_ENABLED", "true");
    const apres = await chemins();
    expect(apres).not.toContain(retiree);
    expect(apres).toHaveLength(avant.length - 1);
  });
});
