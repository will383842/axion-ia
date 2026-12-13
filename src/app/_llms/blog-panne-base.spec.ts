/**
 * Panne de la base : la liste d'articles de llms.txt / llms-full.txt ne doit pas être une liste
 * incomplète mise en cache. Lecture stricte ; en cas d'échec, la réponse part en `no-store`.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({ panne: false, appels: [] as unknown[] }));
vi.mock("@/lib/seo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/seo")>();
  return { ...actual, SITE_URL: "https://axion-ia.com" };
});
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/app/_llms/blog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/blog")>();
  return {
    ...actual,
    articlesBlogPourLlms: async (opts?: { strict?: boolean }) => {
      h.appels.push(opts);
      if (h.panne && opts?.strict) throw new actual.BlogLlmsIndisponibleError();
      return [];
    },
  };
});

import { GET as getLlms } from "../llms.txt/route";
import { GET as getLlmsFull } from "../llms-full.txt/route";

describe("llms : base du blog en panne", () => {
  beforeEach(() => {
    h.panne = false;
    h.appels.length = 0;
  });
  for (const [nom, GET] of [
    ["llms.txt", getLlms],
    ["llms-full.txt", getLlmsFull],
  ] as const) {
    it(`${nom} lit les articles en mode strict`, async () => {
      await GET();
      expect(h.appels).toEqual([{ strict: true }]);
    }, 30_000);
    it(`${nom} répond no-store quand la base est en panne`, async () => {
      h.panne = true;
      const r = await GET();
      expect(r.status).toBe(200);
      expect(r.headers.get("Cache-Control")).toBe("no-store");
    }, 30_000);
    it(`${nom} reste mis en cache quand la base répond`, async () => {
      const r = await GET();
      expect(r.headers.get("Cache-Control")).toMatch(/max-age=3600/);
    }, 30_000);
  }
});

describe("articlesBlogPourLlms (réel)", () => {
  it("lève en mode strict si le sitemap échoue, rend [] sinon", async () => {
    vi.resetModules();
    vi.doUnmock("@/app/_llms/blog");
    vi.doMock("@/app/sitemap", () => ({
      default: async () => {
        throw new Error("db down");
      },
    }));
    vi.doMock("@/lib/prisma", () => ({ prisma: {} }));
    const prev = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://u:p@db.example:5432/x";
    try {
      const m = await import("@/app/_llms/blog");
      await expect(m.articlesBlogPourLlms({ strict: true })).rejects.toBeInstanceOf(
        m.BlogLlmsIndisponibleError,
      );
      await expect(m.articlesBlogPourLlms()).resolves.toEqual([]);
      process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
      await expect(m.articlesBlogPourLlms({ strict: true })).resolves.toEqual([]);
    } finally {
      process.env.DATABASE_URL = prev;
    }
  });
});
