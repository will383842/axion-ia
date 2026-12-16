// @vitest-environment node
/**
 * Audit pages 2026-12 (P11) — llms.txt liste les guides (`/fr/guides/<slug>`) et les actualités
 * (`/fr/actualites/<slug>`) un par un, comme les articles du blog.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/seo", async (o) => ({
  ...(await o<typeof import("@/lib/seo")>()),
  SITE_URL: "https://axion-ia.com",
}));
const h = vi.hoisted(() => ({ news: [] as unknown[] }));
vi.mock("@/app/sitemap", () => ({
  default: async () => [
    { url: "https://axion-ia.com/fr/blog/un-article", lastModified: "2026-12-01" },
    { url: "https://axion-ia.com/fr/guides/guide-ia-pme", lastModified: "2026-12-02" },
    { url: "https://axion-ia.com/fr/blog/categorie/ia", lastModified: "2026-12-03" },
  ],
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    articleTranslation: {
      findMany: async (a: { where: { article?: { isNews?: boolean } } }) =>
        a.where.article?.isNews === true
          ? h.news
          : [
              { slug: "un-article", title: "Un article", excerpt: "R1", metaDescription: null },
              { slug: "guide-ia-pme", title: "Guide IA PME", excerpt: "R2", metaDescription: null },
            ],
    },
  },
}));

import { articlesBlogPourLlms, actualitesPourLlms, sectionActualitesLlms } from "./blog";

describe("llms : guides et actualités listés un par un", () => {
  it("les guides du plan du blog sont listés avec leur URL /fr/guides/", async () => {
    const urls = (await articlesBlogPourLlms()).map((a) => a.url);
    expect(urls).toContain("https://axion-ia.com/fr/guides/guide-ia-pme");
    expect(urls).toContain("https://axion-ia.com/fr/blog/un-article");
    expect(urls.some((u) => u.includes("/categorie/"))).toBe(false);
  });

  it("les actualités publiées donnent une section dédiée", async () => {
    h.news = [
      {
        slug: "actu-1",
        title: "Une actualité",
        excerpt: "Résumé",
        metaDescription: null,
        article: { publishedAt: new Date("2026-12-14T08:00:00Z") },
      },
    ];
    const actus = await actualitesPourLlms();
    expect(actus[0]?.url).toBe("https://axion-ia.com/fr/actualites/actu-1");
    const section = sectionActualitesLlms(actus, "https://axion-ia.com");
    expect(section).toContain("## Actualités");
    expect(section).toContain("(https://axion-ia.com/fr/actualites/actu-1)");
    expect(sectionActualitesLlms([], "https://axion-ia.com")).toBe("");
  });
});
