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
const ldArticle = `<script type="application/ld+json">${JSON.stringify({ "@type": "BlogPosting", image: "/i/a.webp" })}</script>`;
const defauts = (html: string, chemin = "/fr/blog/x") =>
  analyserPage(`${ldArticle}${html}`, { chemin }).images[0]!.defauts;

describe("P-images-3 : nouveaux défauts", () => {
  it("les 14 défauts d'origine restent en tête, dans le même ordre", () => {
    expect(DEFAUTS_IMAGE.slice(0, 14)).toEqual([
      "alt_absent",
      "alt_vide",
      "alt_trop_court",
      "alt_trop_long",
      "alt_nom_fichier",
      "alt_duplique",
      "legende_absente",
      "imageobject_absent",
      "licence_absente",
      "licence_page_absente",
      "auteur_absent",
      "copyright_absent",
      "dimensions_absentes",
      "format_non_moderne",
    ]);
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
    // Fiche de la galerie : la carte de partage est volontairement différente du fichier du JSON-LD.
    const carte = og(`${H}/api/og/galerie/une-image.jpg?v=1-a`);
    expect(analyserPage(`${carte}${ld(`${H}/autre.png`)}`).ogDiffereJsonLd).toBe(false);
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

describe("P-images-3 : cas limites", () => {
  const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
  it("og:image : l'image de l'éditeur ne compte pas comme image du noeud principal", () => {
    const og = `<meta property="og:image" content="${H}/logo.png">`;
    const html = `${og}${ld({
      "@graph": [
        {
          "@type": "Article",
          image: `${H}/og.png`,
          publisher: { "@type": "Organization", image: `${H}/logo.png` },
        },
        { "@type": "Organization", image: `${H}/logo.png` },
      ],
    })}`;
    expect(analyserPage(html).ogDiffereJsonLd).toBe(true);
  });
  it("image d'article trop petite : seulement l'image principale, ImageObject d'abord", () => {
    const html = `${ld({ "@type": "Article", image: `${H}/i/une.webp` })}${ld({
      "@type": "ImageObject",
      contentUrl: `${H}/i/une.webp`,
      width: 1600,
      height: 900,
    })}<img src="/i/une.webp" alt="${ALT}" width="400" height="200"><img src="/i/autre.webp" alt="${ALT} bis" width="300" height="200">`;
    const a = analyserPage(html, { chemin: "/fr/blog/x" });
    expect(a.images[0]!.defauts).not.toContain("image_article_trop_petite");
    expect(a.images[1]!.defauts).not.toContain("image_article_trop_petite");
  });
  it("Service : image principale sans <img> correspondant, la première image sert de hero", () => {
    const html = `${ld({ "@type": "Service", image: `${H}/i/absente.webp` })}<img src="/i/hero.webp" alt="${ALT}" width="400" height="200">`;
    const a = analyserPage(html, { chemin: "/fr/blog/x" });
    expect(a.images[0]!.defauts).toContain("image_article_trop_petite");
  });
  it("hero en fill (sans width ni height) : dimensions de l'ImageObject du noeud principal", () => {
    const hero = `<img src="/i/hero.webp" alt="${ALT}">`;
    const petit = `${ld({ "@type": "Article", image: `${H}/i/absente.webp` })}${ld({
      "@type": "ImageObject",
      contentUrl: `${H}/i/absente.webp`,
      width: 800,
      height: 450,
    })}${hero}`;
    expect(analyserPage(petit, { chemin: "/fr/blog/x" }).images[0]!.defauts).toContain(
      "image_article_trop_petite",
    );
    const grand = petit.replace("800", "1600").replace("450", "900");
    expect(analyserPage(grand, { chemin: "/fr/blog/x" }).images[0]!.defauts).not.toContain(
      "image_article_trop_petite",
    );
  });
  it("og:image = illustration de rubrique /api/og/article/* : exemptée sur les articles seulement", () => {
    const html = `<meta property="og:image" content="${H}/api/og/article/ia-generative">${ld({
      "@type": "Article",
      image: `${H}/i/une.webp`,
    })}`;
    expect(analyserPage(html, { chemin: "/fr/blog/x" }).ogDiffereJsonLd).toBe(false);
    expect(analyserPage(html, { chemin: "/fr/services/x" }).ogDiffereJsonLd).toBe(true);
  });
  it("image:loc : cherchée dans src/srcset seulement, pas dans tout le HTML", () => {
    const html = `<html><a href="/i/seule-dans-lien.webp">x</a><picture><source srcset="/i/a-480.webp 480w, /i/dans-srcset.webp 960w"><img src="/i/a.webp" alt="x"></picture></html>`;
    const r = analyserPage(html, {
      locsDuPlan: [`${H}/i/seule-dans-lien.webp`, `${H}/i/dans-srcset.webp`],
    });
    expect(r.locsAbsentes).toBe(1);
  });

  const prismaVide = () =>
    ({
      siteRoute: { findMany: vi.fn().mockResolvedValue([]) },
      contentGenConfig: {
        upsert: vi.fn().mockResolvedValue({}),
        findUnique: vi.fn().mockResolvedValue(null),
      },
    }) as never;
  it("plan listé par l'index mais illisible : contrôle sauté, rien d'écrit", async () => {
    const index = `<sitemapindex><sitemap><loc>${H}/sitemap-images-nouveau.xml</loc></sitemap></sitemapindex>`;
    const prisma = prismaVide();
    const r = await tacheControleImages({
      prisma,
      env: { CONTROLE_IMAGES_ENABLED: "true" },
      attendre: async () => {},
      lireTexte: async (u) =>
        u.endsWith("sitemap-index.xml")
          ? index
          : u.endsWith(".xml") && !u.includes("nouveau")
            ? `<urlset><url><loc>${H}/fr/p</loc><image:image><image:loc>${H}/i/p.webp</image:loc></image:image></url></urlset>`
            : null,
    });
    expect(r).toEqual({ issue: "saute", motif: "plan_index_illisible" });
    expect(
      (prisma as { contentGenConfig: { upsert: ReturnType<typeof vi.fn> } }).contentGenConfig
        .upsert,
    ).not.toHaveBeenCalled();
  });
  it("plan servi hors index mais vide (sans image:loc) : pas signalé", async () => {
    const index = `<sitemapindex><sitemap><loc>${H}/sitemap-blog.xml</loc></sitemap><sitemap><loc>${H}/sitemaps/images-fr.xml</loc></sitemap></sitemapindex>`;
    const plan = `<urlset><url><loc>${H}/fr/a</loc><image:image><image:loc>${H}/i/a.webp</image:loc></image:image></url></urlset>`;
    const sources: Record<string, string> = {
      [`${H}/sitemap-index.xml`]: index,
      [`${H}/sitemap-blog.xml`]: `<urlset><url><loc>${H}/fr/a</loc></url></urlset>`,
      [`${H}/sitemaps/images-fr.xml`]: plan,
      [`${H}/sitemaps/images-en.xml`]: `<urlset></urlset>`,
    };
    const prisma = prismaVide();
    await tacheControlePlansImages({
      prisma,
      env: { CONTROLE_IMAGES_ENABLED: "true" },
      attendre: async () => {},
      lireTexte: async (u) => sources[u] ?? null,
      sonderImage: async () => ({ statut: 200, contentType: "image/webp" }),
    });
    const v = (
      (prisma as { contentGenConfig: { upsert: ReturnType<typeof vi.fn> } }).contentGenConfig.upsert
        .mock.calls[0]![0] as { create: { value: { parDefaut: Record<string, number> } } }
    ).create.value;
    expect(v.parDefaut["plan_images_hors_index"]).toBe(0);
  });
  it("index illisible : contrôle sauté, rien d'écrit", async () => {
    const prisma = prismaVide();
    const r = await tacheControleImages({
      prisma,
      env: { CONTROLE_IMAGES_ENABLED: "true" },
      attendre: async () => {},
      lireTexte: async (u) => (u.endsWith("sitemap-index.xml") ? null : "<urlset></urlset>"),
    });
    expect(r).toEqual({ issue: "saute", motif: "sitemap_images_indisponible" });
    expect(
      (prisma as { contentGenConfig: { upsert: ReturnType<typeof vi.fn> } }).contentGenConfig
        .upsert,
    ).not.toHaveBeenCalled();
  });
  it("article : la vignette auteur 64x64 ne déclenche rien", () => {
    const html = `${ld({ "@type": "BlogPosting", image: `${H}/i/a.webp` })}${img({ src: "/i/a.webp" })}${img({ src: "/i/auteur.webp", w: 64, h: 64 })}`;
    const tous = analyserPage(html, { chemin: "/fr/blog/x" }).images.flatMap((i) => i.defauts);
    expect(tous).not.toContain("image_article_trop_petite");
  });
  it("tacheControleImages transmet locsDuPlan et enregistre image_loc_absente_du_html", async () => {
    const index = `<sitemapindex><sitemap><loc>${H}/sitemaps/images-fr.xml</loc></sitemap></sitemapindex>`;
    const plan = `<urlset><url><loc>${H}/fr/a</loc><image:image><image:loc>${H}/i/absente.webp</image:loc></image:image></url></urlset>`;
    const prisma = prismaVide();
    await tacheControleImages({
      prisma,
      env: { CONTROLE_IMAGES_ENABLED: "true" },
      attendre: async () => {},
      statut: async () => 200,
      lireTexte: async (u) =>
        u.endsWith("sitemap-index.xml")
          ? index
          : u.endsWith("images-fr.xml")
            ? plan
            : u.endsWith(".xml")
              ? null
              : `<html>${img({ src: "/i/autre.webp" })}</html>`,
    });
    const v = (prisma as { contentGenConfig: { upsert: ReturnType<typeof vi.fn> } })
      .contentGenConfig.upsert.mock.calls[0]![0] as {
      create: { value: { agregat: { parDefaut: Record<string, number> } } };
    };
    expect(v.create.value.agregat.parDefaut["image_loc_absente_du_html"]).toBe(1);
  });
});
