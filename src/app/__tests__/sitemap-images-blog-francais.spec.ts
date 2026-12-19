// Garde-fou seulement : ce test ne couvre pas le code de la PR « alts français » (R4b), il vérifie que le sitemap images du blog reste en français.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findMany: vi.fn(async () => [
        {
          category: { slug: "ia" },
          featuredImage: "https://images.unsplash.com/x.jpg",
          featuredImageAltFr: "robot hand",
          publishedAt: new Date("2026-01-01"),
          templateVariant: null,
          translations: [{ slug: "mon-article", title: "Mon article", updatedAt: new Date() }],
        },
      ]),
    },
    articleTranslation: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock("@/server/content-gen/quality/controle-cas-io", () => ({
  slugsCasNonConformes: async () => new Set<string>(),
}));

describe("sitemap images blog", () => {
  it("n'émet aucun texte d'image anglais", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
    const { GET } = await import("../sitemap-images-blog.xml/route");
    const xml = await (await GET()).text();
    expect(xml).toContain("<image:loc>");
    expect(xml).not.toContain("robot hand");
    expect(xml).not.toMatch(/<image:(title|caption)>/);
  });
});
