import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  CLE_CONFIG_PLANS_IMAGES,
  cleUrl,
  decoderEntitesXml,
  estPlanImages,
  extraireCouples,
  separerPlans,
  tacheControlePlansImages,
  verdictImage,
} from "../plans-images";

const H = "https://axion-ia.com";
const INDEX = `<sitemapindex>
<sitemap><loc>${H}/sitemap/0.xml</loc></sitemap>
<sitemap><loc>${H}/sitemap-blog.xml</loc></sitemap>
<sitemap><loc>${H}/sitemaps/images-fr.xml</loc></sitemap>
<sitemap><loc>${H}/sitemap-images-blog.xml</loc></sitemap>
<sitemap><loc>https://autre.example/sitemap-images-x.xml</loc></sitemap>
</sitemapindex>`;
const PAGES = `<urlset><url><loc>${H}/fr/a</loc></url><url><loc>${H}/fr/galerie?x=1&amp;y=2</loc></url></urlset>`;
const IMG_FR = `<urlset><url><loc>${H}/fr/a</loc><image:image><image:loc>${H}/i/a.webp</image:loc></image:image></url>
<url><loc>${H}/fr/galerie?x=1&amp;y=2</loc><image:image><image:loc>${H}/i/g.webp</image:loc></image:image></url></urlset>`;
const IMG_BLOG = `<urlset><url><loc>${H}/fr/blog/ville-x</loc><image:image><image:loc>${H}/i/b.webp</image:loc></image:image></url></urlset>`;
const ENV = { CONTROLE_IMAGES_ENABLED: "true" };

function faux(indexables: Record<string, boolean>) {
  const upsert = vi.fn().mockResolvedValue({});
  const findUnique = vi.fn().mockResolvedValue(null);
  const findMany = vi.fn(async (a: { where: { pathRendered: { in: string[] } } }) =>
    a.where.pathRendered.in
      .filter((p) => p in indexables)
      .map((p) => ({
        pathRendered: p,
        isIndexable: indexables[p],
        status: "live",
        removedAt: null,
      })),
  );
  return {
    upsert,
    findUnique,
    findMany,
    prisma: { siteRoute: { findMany }, contentGenConfig: { upsert, findUnique } } as never,
  };
}
const SOURCES: Record<string, string> = {
  [`${H}/sitemap-index.xml`]: INDEX,
  [`${H}/sitemap/0.xml`]: PAGES,
  [`${H}/sitemap-blog.xml`]: `<urlset><url><loc>${H}/fr/blog/autre</loc></url></urlset>`,
  [`${H}/sitemaps/images-fr.xml`]: IMG_FR,
  [`${H}/sitemap-images-blog.xml`]: IMG_BLOG,
};
const lireTexte = async (u: string) => SOURCES[u] ?? null;

describe("lecture des plans", () => {
  it("décode les entités avant toute comparaison (&amp; du plan = & de la page)", () => {
    expect(decoderEntitesXml("a?x=1&amp;y=2&#38;z")).toBe("a?x=1&y=2&z");
    expect(cleUrl(decoderEntitesXml(`${H}/fr/g?x=1&amp;y=2`))).toBe(cleUrl(`${H}/fr/g?x=1&y=2`));
  });
  it("reconnaît tous les plans d'images de l'index, hôte du site seulement", () => {
    expect(estPlanImages(`${H}/sitemaps/images-equipe.xml`)).toBe(true);
    expect(estPlanImages(`${H}/sitemap-images-villes-t2.xml`)).toBe(true);
    expect(estPlanImages(`${H}/sitemap-blog.xml`)).toBe(false);
    const p = separerPlans(INDEX);
    expect(p.images).toHaveLength(2);
    expect(p.pages).toHaveLength(2);
  });
  it("couples page × image", () => {
    expect(extraireCouples(IMG_FR)).toHaveLength(2);
  });
  it("verdict d'image : 200 et image/* exigés ; injoignable n'est pas un défaut", () => {
    expect(verdictImage({ statut: 200, contentType: "image/webp" })).toBeNull();
    expect(verdictImage({ statut: 404, contentType: "text/html" })).toBe("image_non_200");
    expect(verdictImage({ statut: 200, contentType: "text/html" })).toBe("image_pas_une_image");
    expect(verdictImage({ statut: 200, contentType: null })).toBe("image_pas_une_image");
    expect(verdictImage({ statut: null, contentType: null })).toBeNull();
  });
});

describe("tâche plans d'images", () => {
  it("éteinte : ni lecture ni base", async () => {
    const { prisma, findMany, upsert } = faux({});
    const lt = vi.fn();
    const r = await tacheControlePlansImages({ prisma, lireTexte: lt, env: {} });
    expect(r).toEqual({ issue: "saute", motif: "controle_images_eteint" });
    expect(lt).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
  it("index illisible : rien n'est écrit", async () => {
    const { prisma, upsert } = faux({});
    const r = await tacheControlePlansImages({ prisma, env: ENV, lireTexte: async () => null });
    expect(r).toEqual({ issue: "saute", motif: "sitemap_index_indisponible" });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("une page d'un plan d'images absente des plans de pages rougit (cas des 28 villes du blog)", async () => {
    const { prisma, upsert } = faux({
      "/fr/a": true,
      "/fr/galerie": true,
      "/fr/blog/ville-x": true,
    });
    const r = await tacheControlePlansImages({
      prisma,
      env: ENV,
      lireTexte,
      attendre: async () => {},
      sonderImage: async () => ({ statut: 200, contentType: "image/webp" }),
    });
    expect(r).toMatchObject({ issue: "fait", couples: 3, sondees: 3, defauts: 1 });
    const v = (upsert.mock.calls[0]![0] as { create: { value: Record<string, unknown> } }).create
      .value as { parDefaut: Record<string, number>; echantillon: unknown[] };
    expect(v.parDefaut.page_hors_plan_de_pages).toBe(1);
    expect(JSON.stringify(v)).not.toContain("https://");
  });
  it("page non indexable ou inconnue de l'inventaire, image en 404 ou en text/html : tous comptés", async () => {
    const { prisma, upsert } = faux({ "/fr/a": false, "/fr/galerie": true });
    await tacheControlePlansImages({
      prisma,
      env: ENV,
      lireTexte,
      attendre: async () => {},
      sonderImage: async (u) =>
        u.endsWith("a.webp")
          ? { statut: 404, contentType: null }
          : u.endsWith("g.webp")
            ? { statut: 200, contentType: "text/html" }
            : { statut: 200, contentType: "image/webp" },
    });
    const v = (
      upsert.mock.calls[0]![0] as { create: { value: { parDefaut: Record<string, number> } } }
    ).create.value.parDefaut;
    expect(v.page_non_indexable).toBe(1);
    expect(v.page_inconnue_inventaire).toBe(0);
    expect(v.image_non_200).toBe(1);
    expect(v.image_pas_une_image).toBe(1);
    expect(v.page_hors_plan_de_pages).toBe(1);
  });
  it("page absente de l'inventaire : défaut distinct, jamais « non indexable »", async () => {
    const { prisma, upsert } = faux({ "/fr/a": true });
    await tacheControlePlansImages({
      prisma,
      env: ENV,
      lireTexte,
      attendre: async () => {},
      sonderImage: async () => ({ statut: 200, contentType: "image/webp" }),
    });
    const v = (
      upsert.mock.calls[0]![0] as { create: { value: { parDefaut: Record<string, number> } } }
    ).create.value.parDefaut;
    expect(v.page_inconnue_inventaire).toBe(1);
    expect(v.page_non_indexable).toBe(0);
  });
  it("un défaut d'image est gardé au passage suivant tant que l'image n'est pas re-sondée", async () => {
    const { prisma, upsert, findUnique } = faux({
      "/fr/a": true,
      "/fr/galerie": true,
      "/fr/blog/ville-x": true,
    });
    const s: Record<string, string> = {
      ...SOURCES,
      [`${H}/sitemap-blog.xml`]: `<urlset><url><loc>${H}/fr/blog/ville-x</loc></url></urlset>`,
    };
    const sonderImage = async (u: string) =>
      u.endsWith("a.webp")
        ? { statut: 404, contentType: null }
        : { statut: 200, contentType: "image/webp" };
    await tacheControlePlansImages({
      prisma,
      env: ENV,
      lireTexte: async (u) => s[u] ?? null,
      attendre: async () => {},
      sonderImage,
    });
    const premier = (upsert.mock.calls[0]![0] as { create: { value: Record<string, unknown> } })
      .create.value;
    expect((premier["parDefaut"] as Record<string, number>).image_non_200).toBe(1);
    // Second passage repris au curseur 1 : a.webp n'est pas re-sondée, son défaut est conservé.
    findUnique.mockResolvedValue({ value: { ...premier, curseur: 1 } });
    await tacheControlePlansImages({
      prisma,
      env: ENV,
      lireTexte: async (u) => s[u] ?? null,
      attendre: async () => {},
      sonderImage: async () => ({ statut: 200, contentType: "image/webp" }),
    });
    const second = (upsert.mock.calls[1]![0] as { create: { value: Record<string, unknown> } })
      .create.value;
    expect((second["parDefaut"] as Record<string, number>).image_non_200).toBe(1);
  });
  it("deux images /_next/image?url=A et ?url=B : la clé garde la requête, l'une en 404 ne s'efface pas devant l'autre en 200", async () => {
    const { prisma, upsert } = faux({
      "/fr/a": true,
      "/fr/galerie": true,
      "/fr/blog/ville-x": true,
    });
    const A = `${H}/_next/image?url=A&amp;w=1200&amp;q=75`;
    const B = `${H}/_next/image?url=B&amp;w=1200&amp;q=75`;
    const s: Record<string, string> = {
      ...SOURCES,
      [`${H}/sitemap-blog.xml`]: `<urlset><url><loc>${H}/fr/blog/ville-x</loc></url></urlset>`,
      [`${H}/sitemap-images-blog.xml`]: `<urlset><url><loc>${H}/fr/blog/ville-x</loc><image:image><image:loc>${A}</image:loc></image:image><image:loc>${B}</image:loc></url></urlset>`,
    };
    await tacheControlePlansImages({
      prisma,
      env: ENV,
      lireTexte: async (u) => s[u] ?? null,
      attendre: async () => {},
      sonderImage: async (u) =>
        u.includes("url=A")
          ? { statut: 404, contentType: null }
          : { statut: 200, contentType: "image/webp" },
    });
    const v = (upsert.mock.calls[0]![0] as { create: { value: Record<string, unknown> } }).create
      .value;
    expect((v["parDefaut"] as Record<string, number>).image_non_200).toBe(1);
    expect(Object.keys(v["defautsImages"] as object)).toEqual(["/_next/image?url=A&w=1200&q=75"]);
  });
  it("l'échantillon est réparti par type de défaut", async () => {
    const { prisma, upsert } = faux({ "/fr/a": false, "/fr/galerie": true });
    await tacheControlePlansImages({
      prisma,
      env: ENV,
      lireTexte,
      attendre: async () => {},
      sonderImage: async () => ({ statut: 404, contentType: null }),
    });
    const e = (
      upsert.mock.calls[0]![0] as {
        create: { value: { echantillon: Array<{ defaut: string }> } };
      }
    ).create.value.echantillon;
    expect(e.some((x) => x.defaut === "image_non_200")).toBe(true);
    expect(e.some((x) => x.defaut === "page_hors_plan_de_pages")).toBe(true);
  });
  it("tout est conforme : zéro défaut", async () => {
    const { prisma } = faux({ "/fr/a": true, "/fr/galerie": true, "/fr/blog/ville-x": true });
    const s: Record<string, string> = {
      ...SOURCES,
      [`${H}/sitemap-blog.xml`]: `<urlset><url><loc>${H}/fr/blog/ville-x</loc></url></urlset>`,
    };
    const r = await tacheControlePlansImages({
      prisma,
      env: ENV,
      lireTexte: async (u) => s[u] ?? null,
      attendre: async () => {},
      sonderImage: async () => ({ statut: 200, contentType: "image/avif" }),
    });
    expect(r).toMatchObject({ issue: "fait", defauts: 0 });
    expect(CLE_CONFIG_PLANS_IMAGES).toBe("seo:images-plans");
  });
});

describe("branchement", () => {
  it("le worker appelle le contrôle des plans sous la même tâche, forme de job inchangée", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/queue/workers/seo-pilotage-worker.ts"),
      "utf8",
    );
    expect(src).toContain("tacheControlePlansImages");
    expect(src).toMatch(/tache === "controle-images"[\s\S]{0,1500}tacheControlePlansImages/);
  });
});
