/**
 * P-sitemap-4 — sitemap-avis.xml : la présence d'avis se lit en mode STRICT.
 * Aucun mock de `avisPublies` / `presence` : seul Prisma est simulé, pour prouver qu'une panne
 * de base donne 503 (et non 404, ce que rendait la lecture qui avale l'erreur).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => ({
  findUnique: vi.fn(),
  aggregate: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteSetting: { findUnique: h.findUnique },
    customerReview: { aggregate: h.aggregate, findMany: h.findMany },
  },
}));
vi.mock("@/server/reviews/queries", () => ({
  getOffreFacets: async () => [],
  getCityFacets: async () => [],
  getSectorFacets: async () => [],
  getDepartmentFacets: async () => [],
}));

const panne = (code = "P1001") => Object.assign(new Error("Can't reach database server"), { code });

async function appeler(): Promise<Response> {
  vi.resetModules();
  const m = (await import("@/app/sitemap-avis.xml/route")) as { GET: () => Promise<Response> };
  return m.GET();
}

beforeEach(() => {
  h.findUnique.mockReset();
  h.aggregate.mockReset();
  h.findMany.mockReset();
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sitemap-avis.xml · présence lue en strict", () => {
  it("panne en lisant le bouton général → 503 + Retry-After + no-store (pas 404)", async () => {
    h.findUnique.mockRejectedValue(panne());
    const res = await appeler();
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("300");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("panne en comptant les avis → 503", async () => {
    h.findUnique.mockResolvedValue({ value: { actif: true } });
    h.aggregate.mockRejectedValue(panne("P2024"));
    expect((await appeler()).status).toBe(503);
  });

  it("panne P2037 (trop de connexions) en lisant la présence → 503", async () => {
    h.findUnique.mockRejectedValue(panne("P2037"));
    expect((await appeler()).status).toBe(503);
  });

  it("erreur ordinaire (pas une panne) → remonte, ni 503 ni 404", async () => {
    h.findUnique.mockRejectedValue(new Error("bug de requête"));
    await expect(appeler()).rejects.toThrow("bug de requête");
  });

  it("bouton éteint → 404 (vrai « aucun avis »)", async () => {
    h.findUnique.mockResolvedValue({ value: { actif: false } });
    expect((await appeler()).status).toBe(404);
  });

  it("allumé mais moins de 3 avis → 404", async () => {
    h.findUnique.mockResolvedValue({ value: { actif: true } });
    h.aggregate.mockResolvedValue({ _count: { _all: 2 }, _avg: { rating: 5 } });
    expect((await appeler()).status).toBe(404);
  });

  it("allumé, 3 avis, panne sur la liste → 503 ; liste vide de panne → 200", async () => {
    h.findUnique.mockResolvedValue({ value: { actif: true } });
    h.aggregate.mockResolvedValue({ _count: { _all: 3 }, _avg: { rating: 5 } });
    h.findMany.mockRejectedValue(panne());
    expect((await appeler()).status).toBe(503);
    h.findMany.mockResolvedValue([]);
    expect((await appeler()).status).toBe(200);
  });
});
