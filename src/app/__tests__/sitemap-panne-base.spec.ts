/**
 * P-sitemap-4 — « vide voulu » ≠ « panne ».
 *
 * Par route : rejet Prisma = 503 + Retry-After + no-store ; base vide (comptes
 * réussis à 0) = plan vide correct en 200 ; build stub (`stub.invalid`) = 200.
 * Pour l'index : un compteur conditionnel qui lève une panne = tout l'index en 503.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany, findFirst: vi.fn(async () => null) },
    jobOffer: { findMany },
    customerReview: { findMany },
    imageAsset: { findMany },
    pressRelease: { findMany },
  },
}));
vi.mock("@/server/reviews/queries", () => ({
  getOffreFacets: async () => [],
  getCityFacets: async () => [],
  getSectorFacets: async () => [],
  getDepartmentFacets: async () => [],
}));
vi.mock("@/server/content-gen/quality/controle-cas-io", () => ({
  slugsCasNonConformes: async () => new Set<string>(),
}));
vi.mock("@/server/epingles/sitemap", () => ({
  lireEpinglesPourSitemap: async () => [],
  entreesEpinglesSitemap: () => [],
}));

vi.mock("@/server/reviews/presence", () => ({ avisPubliesStrict: async () => true }));

const ROUTES: ReadonlyArray<readonly [string, string]> = [
  ["carrieres", "@/app/sitemap-carrieres.xml/route"],
  ["avis", "@/app/sitemap-avis.xml/route"],
  ["images-blog", "@/app/sitemap-images-blog.xml/route"],
  ["news", "@/app/sitemap-news.xml/route"],
  ["news-evergreen", "@/app/sitemap-news-evergreen.xml/route"],
  ["images-fr", "@/app/sitemaps/images-fr.xml/route"],
  ["images-en", "@/app/sitemaps/images-en.xml/route"],
];

async function charger(chemin: string): Promise<() => Promise<Response>> {
  vi.resetModules();
  const m = (await import(/* @vite-ignore */ chemin)) as { GET: () => Promise<Response> };
  return m.GET;
}

const erreurPanne = (code = "P1001") =>
  Object.assign(new Error("Can't reach database server"), { code });

beforeEach(() => {
  findMany.mockReset();
  vi.stubEnv("EN_LOCALE_ENABLED", "true");
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.doMock("@/lib/prisma", () => ({
    prisma: {
      article: { findMany, findFirst: vi.fn(async () => null) },
      jobOffer: { findMany },
      customerReview: { findMany },
      imageAsset: { findMany },
      pressRelease: { findMany },
    },
  }));
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe.each(ROUTES)("sitemap %s", (_nom, chemin) => {
  it("panne Prisma → 503 + Retry-After + no-store, sans <url>", async () => {
    findMany.mockRejectedValue(erreurPanne());
    const res = await (await charger(chemin))();
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("300");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.text()).not.toContain("<url>");
  });

  it("base vide (compte 0 réussi) → 200, plan XML valide", async () => {
    findMany.mockResolvedValue([]);
    const res = await (await charger(chemin))();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).not.toBe("no-store");
    expect(await res.text()).toContain("<urlset");
  });

  it("build stub.invalid → 200 sans lever (vraie base factice, findMany jamais appelé)", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    vi.doUnmock("@/lib/prisma");
    const res = await (await charger(chemin))();
    expect(res.status).toBe(200);
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe.each(ROUTES.filter(([nom]) => !nom.startsWith("news")))(
  "sitemap %s · hors panne",
  (nom, chemin) => {
    it("erreur de requête ordinaire (pas une panne) → pas de 503, l'erreur remonte", async () => {
      if (nom === "avis") {
        vi.doMock("@/server/reviews/presence", () => ({ avisPubliesStrict: async () => true }));
      }
      findMany.mockRejectedValue(new Error("bug de requête"));
      const sortie = await (
        await charger(chemin)
      )().then(
        (r) => r.status,
        () => "rejet",
      );
      expect(sortie).toBe("rejet");
      vi.doUnmock("@/server/reviews/presence");
    });
  },
);

describe.each(ROUTES.filter(([nom]) => nom.startsWith("news")))(
  "sitemap %s · hors panne",
  (_nom, chemin) => {
    it("erreur de requête ordinaire (pas une panne) → pas de 503, l'erreur remonte", async () => {
      findMany.mockRejectedValue(new Error("bug de requête"));
      const sortie = await (
        await charger(chemin)
      )().then(
        (r) => r.status,
        () => "rejet",
      );
      expect(sortie).not.toBe(503);
    });
  },
);

describe("sitemap-presse.xml", { timeout: 60_000 }, () => {
  it("panne Prisma → 503 + Retry-After + no-store", async () => {
    findMany.mockRejectedValue(erreurPanne("P1001"));
    const res = await (await charger("@/app/sitemap-presse.xml/route"))();
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("300");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("aucun communiqué (compte 0 réussi) → 200, plan vide", async () => {
    findMany.mockResolvedValue([]);
    const res = await (await charger("@/app/sitemap-presse.xml/route"))();
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain("<url>");
  });
});
