import { describe, expect, it, vi } from "vitest";

import { analyserPage, DEFAUTS_IMAGE, plansImagesDeIndex, PLANS_IMAGES_SERVIS } from "../analyse";
import { DEFAUTS_PLANS_IMAGES, tacheControlePlansImages } from "../plans-images";
import { tacheControleImages } from "../tache";

const H = "https://axion-ia.com";
const ALT = "Une équipe forme des dirigeants à l'intelligence artificielle";
const img = (o: { alt?: string; w?: number; h?: number; src?: string } = {}) =>
  `<img src="${o.src ?? "/i/a.webp"}" alt="${o.alt ?? ALT}" width="${o.w ?? 1600}" height="${o.h ?? 900}">`;
const fig = (corps: string, legende = "Légende") =>
  `<figure>${corps}<figcaption>${legende}</figcaption></figure>`;
const defauts = (html: string, chemin = "/fr/blog/x") =>
  analyserPage(html, { chemin }).images[0]!.defauts;

describe("P-images-3 : nouveaux défauts", () => {
  it("les 14 défauts d'origine restent en tête, dans le même ordre", () => {
    expect(DEFAUTS_IMAGE.slice(0, 14)[0]).toBe("alt_absent");
    expect(DEFAUTS_IMAGE[13]).toBe("format_non_moderne");
  });
  it("légende commençant par « Mise en situation »", () => {
    expect(defauts(fig(img(), "Mise en situation : un atelier"))).toContain(
      "legende_mise_en_situation",
    );
    expect(defauts(fig(img(), "Un atelier de Mise en situation"))).not.toContain(
      "legende_mise_en_situation",
    );
  });
  it("alt contenant « générée par IA »", () => {
    expect(defauts(fig(img({ alt: `${ALT} (image générée par IA)` })))).toContain(
      "alt_genere_par_ia",
    );
    expect(defauts(fig(img()))).not.toContain("alt_genere_par_ia");
  });
  it("image d'article < 1200 px de large ou < 300000 pixels (articles seulement)", () => {
    expect(defauts(fig(img({ w: 800, h: 900 })))).toContain("image_article_trop_petite");
    expect(defauts(fig(img({ w: 1200, h: 200 })))).toContain("image_article_trop_petite");
    expect(defauts(fig(img({ w: 1600, h: 900 })))).not.toContain("image_article_trop_petite");
    expect(defauts(fig(img({ w: 800, h: 900 })), "/fr/services/x")).not.toContain(
      "image_article_trop_petite",
    );
  });
  it("image:loc du plan absente du HTML de sa page", () => {
    const html = `<html>${fig(img({ src: "/i/presente.webp" }))}</html>`;
    expect(
      analyserPage(html, { locsDuPlan: [`${H}/i/presente.webp`, `${H}/i/absente.webp`] })
        .locsAbsentes,
    ).toBe(1);
    expect(analyserPage(html, { locsDuPlan: [`${H}/i/presente.webp`] }).locsAbsentes).toBe(0);
  });
  it("og:image différente de l'image du JSON-LD", () => {
    const ld = (u: string) =>
      `<script type="application/ld+json">${JSON.stringify({ "@type": "Article", image: u })}</script>`;
    const og = (u: string) => `<meta property="og:image" content="${u}">`;
    expect(analyserPage(`${og(`${H}/og.png`)}${ld(`${H}/autre.png`)}`).ogDiffereJsonLd).toBe(true);
    expect(analyserPage(`${og(`${H}/og.png`)}${ld(`${H}/og.png`)}`).ogDiffereJsonLd).toBe(false);
    expect(analyserPage(og(`${H}/og.png`)).ogDiffereJsonLd).toBe(false);
  });
  it("plan d'images servi mais hors index", async () => {
    const index = `<sitemapindex><sitemap><loc>${H}/sitemap-blog.xml</loc></sitemap><sitemap><loc>${H}/sitemaps/images-fr.xml</loc></sitemap></sitemapindex>`;
    const plan = `<urlset><url><loc>${H}/fr/a</loc><image:image><image:loc>${H}/i/a.webp</image:loc></image:image></url></urlset>`;
    const sources: Record<string, string> = {
      [`${H}/sitemap-index.xml`]: index,
      [`${H}/sitemap-blog.xml`]: `<urlset><url><loc>${H}/fr/a</loc></url></urlset>`,
      [`${H}/sitemaps/images-fr.xml`]: plan,
      [`${H}/sitemaps/images-equipe.xml`]: plan,
    };
    const upsert = vi.fn().mockResolvedValue({});
    const prisma = {
      siteRoute: { findMany: vi.fn().mockResolvedValue([]) },
      contentGenConfig: { upsert, findUnique: vi.fn().mockResolvedValue(null) },
    } as never;
    expect(DEFAUTS_PLANS_IMAGES).toContain("plan_images_hors_index");
    await tacheControlePlansImages({
      prisma,
      env: { CONTROLE_IMAGES_ENABLED: "true" },
      attendre: async () => {},
      lireTexte: async (u) => sources[u] ?? null,
      sonderImage: async () => ({ statut: 200, contentType: "image/webp" }),
    });
    const v = (
      upsert.mock.calls[0]![0] as { create: { value: { parDefaut: Record<string, number> } } }
    ).create.value;
    expect(v.parDefaut["plan_images_hors_index"]).toBe(1);
  });
});

describe("P-images-3 : tous les plans d'images sont lus", () => {
  it("au moins 5 plans lus (index + plans servis hors index)", async () => {
    const index = `<sitemapindex><sitemap><loc>${H}/sitemaps/images-fr.xml</loc></sitemap><sitemap><loc>${H}/sitemap-images-blog.xml</loc></sitemap><sitemap><loc>${H}/sitemap-images-nouveau.xml</loc></sitemap></sitemapindex>`;
    const lus: string[] = [];
    const upsert = vi.fn().mockResolvedValue({});
    const prisma = {
      siteRoute: { findMany: vi.fn().mockResolvedValue([]) },
      contentGenConfig: { upsert, findUnique: vi.fn().mockResolvedValue(null) },
    } as never;
    const r = await tacheControleImages({
      prisma,
      env: { CONTROLE_IMAGES_ENABLED: "true" },
      attendre: async () => {},
      statut: async () => 200,
      lireTexte: async (u) => {
        lus.push(u);
        if (u.endsWith("sitemap-index.xml")) return index;
        if (u.endsWith(".xml")) {
          const nom = u.split("/").pop()!;
          return `<urlset><url><loc>${H}/fr/p-${nom}</loc><image:image><image:loc>${H}/i/${nom}.webp</image:loc></image:image></url></urlset>`;
        }
        return `<html>${fig(img())}</html>`;
      },
    });
    expect(r).toMatchObject({ issue: "fait" });
    expect((r as { plans: number }).plans).toBeGreaterThanOrEqual(5);
    expect(lus).toContain(`${H}/sitemap-images-nouveau.xml`);
    for (const c of PLANS_IMAGES_SERVIS) expect(lus).toContain(`${H}${c}`);
    expect(plansImagesDeIndex(index)).toHaveLength(3);
  });
});
