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

import { VILLES } from "@/content/villes";
import {
  buildPlanImagesVillesXml,
  MAX_VILLES_PAR_VISUEL,
} from "@/server/image-bank/utils/villes-sitemap";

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
      expect(n, loc).toBeLessThanOrEqual(MAX_VILLES_PAR_VISUEL);
    }
  });

  it("les routes mortes t2 et t3-t4 n'existent plus", () => {
    for (const d of ["sitemap-images-villes-t2.xml", "sitemap-images-villes-t3-t4.xml"]) {
      expect(existsSync(path.join(process.cwd(), "src/app", d)), d).toBe(false);
    }
  });
});

describe("buildPlanImagesVillesXml", () => {
  const villes = VILLES.slice(0, 6);

  it("ville sans visuel propre : aucune image déclarée", () => {
    const xml = buildPlanImagesVillesXml(villes, () => null, "test");
    expect(xml).not.toContain("<image:image>");
    expect(xml).not.toMatch(ABANDONNEES);
  });

  it("un visuel propre à une ville est déclaré, loc seul", () => {
    const xml = buildPlanImagesVillesXml(
      villes,
      (v) => (v.slug === villes[0]!.slug ? "banniere-propre" : null),
      "test",
    );
    expect(xml.match(/<image:loc>/g)).toHaveLength(1);
    expect(xml).toContain("/images/banniere-propre.webp");
    expect(xml).not.toMatch(ABANDONNEES);
  });

  it("le même visuel sur plus de 3 villes n'est déclaré nulle part", () => {
    const xml = buildPlanImagesVillesXml(villes, () => "visuel-generique", "test");
    expect(xml).not.toContain("<image:image>");
  });

  it("jusqu'à 3 villes pour un même visuel : déclaré", () => {
    const xml = buildPlanImagesVillesXml(villes.slice(0, 3), () => "visuel-partage", "test");
    expect(xml.match(/<image:loc>/g)).toHaveLength(3);
  });
});
