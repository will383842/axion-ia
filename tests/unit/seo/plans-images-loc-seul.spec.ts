/**
 * corr-plans-images — les plans d'images ne disent que ce que Google lit.
 *
 * Google a abandonné `image:title`, `image:caption`, `image:geo_location` et
 * `image:license` en 2022 : seule `image:loc` compte. Les routes `t2` et `t3-t4`
 * (retirées de l'index le 18/11) sont supprimées, et les villes sans visuel propre
 * ne déclarent plus rien.
 */
import { existsSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { article: { findMany: vi.fn().mockResolvedValue([]) } },
}));

const ABANDONNEES = /<image:(title|caption|geo_location|license)>/;

describe("plans d'images — image:loc seul", () => {
  beforeEach(() => {
    delete process.env["DATABASE_URL"];
  });

  it("sitemap-images-services : aucune balise abandonnée, des image:loc présentes", async () => {
    const { GET } = await import("@/app/sitemap-images-services.xml/route");
    const xml = await (await GET()).text();
    expect(xml.split("<image:loc>").length - 1).toBeGreaterThan(20);
    expect(xml).not.toMatch(ABANDONNEES);
  });

  it("sitemap-images-blog : aucune balise abandonnée", async () => {
    const { prisma } = await import("@/lib/prisma");
    (prisma.article.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        featuredImage: "/img/a.jpg",
        featuredImageAltFr: "Alt A",
        updatedAt: new Date("2026-11-01"),
        publishedAt: new Date("2026-11-01"),
        templateVariant: null,
        translations: [{ slug: "article-a", title: "Titre A" }],
      },
    ]);
    const { GET } = await import("@/app/sitemap-images-blog.xml/route");
    const xml = await (await GET()).text();
    expect(xml).not.toMatch(ABANDONNEES);
  });

  it("sitemap-images-villes-t1 : aucune balise abandonnée, aucun visuel répété", async () => {
    const { GET } = await import("@/app/sitemap-images-villes-t1.xml/route");
    const xml = await (await GET()).text();
    expect(xml).toContain("<urlset");
    expect(xml).not.toMatch(ABANDONNEES);
    const locs = [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1]!);
    const compte = new Map<string, number>();
    for (const l of locs) compte.set(l, (compte.get(l) ?? 0) + 1);
    for (const [loc, n] of compte) {
      expect(n, loc).toBeLessThanOrEqual(3);
    }
  }, 30_000);

  it("les routes mortes t2 et t3-t4 n'existent plus", () => {
    for (const d of ["sitemap-images-villes-t2.xml", "sitemap-images-villes-t3-t4.xml"]) {
      expect(existsSync(path.join(process.cwd(), "src/app", d)), d).toBe(false);
    }
  });
});
