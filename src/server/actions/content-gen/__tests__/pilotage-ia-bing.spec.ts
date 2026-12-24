// Branchement de l'onglet « IA et Bing » : le relevé Bing et les sources ne sont lus qu'allumés.
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  releve: vi.fn(async () => "releve"),
  sources: vi.fn(async () => "sources"),
}));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u", email: "a@b.c", role: "admin" } }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/server/seo-pilotage/lecture-unique/ia-bing", async (original) => ({
  ...(await original<object>()),
  lireRobotsIa: async () => null,
  lireBingSemaines: async () => null,
  lireIndexNowJours: async () => null,
  lireReleveBing: m.releve,
}));
vi.mock("@/server/seo-pilotage/sources-trafic/historique", () => ({ lireSourcesEcran: m.sources }));

import { chargerIaBing } from "../pilotage";

afterEach(() => vi.unstubAllEnvs());

describe("chargerIaBing", () => {
  it("éteint : ni relevé Bing ni sources, aucune lecture", async () => {
    vi.stubEnv("BING_RELEVE_ENABLED", "");
    vi.stubEnv("SOURCES_TRAFIC_ENABLED", "");
    const r = await chargerIaBing();
    expect(r).not.toHaveProperty("releveBing");
    expect(r).not.toHaveProperty("sources");
    expect(m.releve).not.toHaveBeenCalled();
    expect(m.sources).not.toHaveBeenCalled();
  });
  it("allumé : releveBing et sources sont transmis à l'écran", async () => {
    vi.stubEnv("BING_RELEVE_ENABLED", "true");
    vi.stubEnv("SOURCES_TRAFIC_ENABLED", "true");
    expect(await chargerIaBing()).toMatchObject({ releveBing: "releve", sources: "sources" });
  });
});
