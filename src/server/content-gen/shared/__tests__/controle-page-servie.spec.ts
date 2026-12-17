// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  analyserPageServie,
  controlerPageServie,
  estEcartAlertable,
  estUrlControlable,
  presentDansSitemap,
  urlEstDuSite,
} from "../controle-page-servie";

const SITE = "https://axion-ia.com";
const URL_PAGE = `${SITE}/fr/blog/mon-article`;
const IMG = `${SITE}/illustrations/blog/mon-article.webp`;

function page(
  opts: {
    canonical?: string | null;
    og?: string[];
    jsonld?: string[];
    extraHead?: string;
  } = {},
): string {
  const canonical =
    opts.canonical === null ? "" : `<link rel="canonical" href="${opts.canonical ?? URL_PAGE}"/>`;
  const og = (
    opts.og ?? [
      `<meta property="og:type" content="article"/>`,
      `<meta property="og:title" content="Titre"/>`,
      `<meta property="og:image" content="${IMG}"/>`,
    ]
  ).join("");
  const ld = (
    opts.jsonld ?? [
      JSON.stringify([
        { "@type": "BreadcrumbList" },
        {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: "Titre",
          datePublished: "2026-12-01",
          dateModified: "2026-12-02",
          author: { "@type": "Person", name: "A" },
          publisher: { "@id": "#organization" },
          image: [IMG],
        },
      ]),
    ]
  )
    .map((j) => `<script type="application/ld+json">${j}</script>`)
    .join("");
  const balisage = `<meta name="description" content="${"d".repeat(130)}"/><meta name="robots" content="index, follow, max-image-preview:large"/><meta name="twitter:card" content="summary_large_image"/><meta property="article:published_time" content="2026-12-01"/>`;
  return `<html><head><title>Un titre d'article assez long · Axion-IA.com</title>${balisage}${canonical}${og}${ld}${opts.extraHead ?? ""}</head><body><h1>Titre</h1><h2>a</h2><h2>b</h2><h2>c</h2></body></html>`;
}

const codes = (html: string) => analyserPageServie(html, URL_PAGE).map((e) => e.code);

describe("analyserPageServie", () => {
  it("page conforme : aucun écart", () => {
    expect(codes(page())).toEqual([]);
  });
  it("canonique absente", () => {
    expect(codes(page({ canonical: null }))).toContain("canonique-absente");
  });
  it("canonique relative ou différente de l'URL servie", () => {
    expect(codes(page({ canonical: "/fr/blog/mon-article" }))).toContain("canonique-differente");
    expect(codes(page({ canonical: `${SITE}/fr/blog/autre` }))).toContain("canonique-differente");
  });
  it("canonique acceptée avec attributs dans un autre ordre", () => {
    const h = page({ canonical: null, extraHead: `<link href="${URL_PAGE}" rel="canonical">` });
    expect(codes(h)).toEqual([]);
  });
  it("deux og:image = plusieurs images d'en-tête", () => {
    const h = page({
      og: [
        `<meta property="og:type" content="article"/>`,
        `<meta property="og:title" content="T"/>`,
        `<meta property="og:image" content="${IMG}"/>`,
        `<meta property="og:image" content="${SITE}/autre.webp"/>`,
      ],
    });
    expect(codes(h)).toContain("image-multiple");
  });
  it("image JSON-LD différente de og:image", () => {
    const h = page({
      jsonld: [
        JSON.stringify({ "@type": "BlogPosting", headline: "T", image: `${SITE}/autre.webp` }),
      ],
    });
    expect(codes(h)).toContain("image-incoherente");
  });
  it("JSON-LD absent", () => {
    expect(codes(page({ jsonld: [] }))).toContain("jsonld-absent");
  });
  it("JSON-LD illisible", () => {
    expect(codes(page({ jsonld: ["{pas du json"] }))).toContain("jsonld-illisible");
  });
  it("JSON-LD lisible sans type article", () => {
    const h = page({ jsonld: [JSON.stringify({ "@type": "FAQPage" })] });
    expect(codes(h)).toContain("jsonld-article-absent");
  });
  it("JSON-LD en @graph", () => {
    const h = page({
      jsonld: [
        JSON.stringify({
          "@graph": [
            { "@type": "BreadcrumbList" },
            { "@type": "NewsArticle", headline: "T", image: IMG },
          ],
        }),
      ],
    });
    expect(codes(h)).toEqual([]);
  });
  it("Open Graph incomplet", () => {
    const h = page({ og: [`<meta property="og:image" content="${IMG}"/>`] });
    const c = codes(h);
    expect(c).toContain("og-type-invalide");
    expect(c).toContain("og-titre-absent");
  });
  it("og:image relative", () => {
    const h = page({
      og: [
        `<meta property="og:type" content="article"/>`,
        `<meta property="og:title" content="T"/>`,
        `<meta property="og:image" content="/x.webp"/>`,
      ],
    });
    expect(codes(h)).toContain("og-image-invalide");
  });
});

describe("presentDansSitemap", () => {
  const xml = `<urlset><url><loc>${URL_PAGE}</loc></url><url><loc> ${SITE}/fr/blog/b </loc></url></urlset>`;
  it("trouve une URL, tolère les espaces", () => {
    expect(presentDansSitemap(xml, URL_PAGE)).toBe(true);
    expect(presentDansSitemap(xml, `${SITE}/fr/blog/b`)).toBe(true);
  });
  it("ne confond pas un préfixe", () => {
    expect(presentDansSitemap(xml, `${SITE}/fr/blog/mon`)).toBe(false);
  });
});

describe("urlEstDuSite / estUrlControlable", () => {
  it("refuse tout autre hôte", () => {
    expect(urlEstDuSite(URL_PAGE, SITE)).toBe(true);
    expect(urlEstDuSite("https://evil.example/fr/blog/x", SITE)).toBe(false);
    expect(urlEstDuSite("https://axion-ia.com.evil.example/fr/blog/x", SITE)).toBe(false);
    expect(urlEstDuSite("http://axion-ia.com/fr/blog/x", SITE)).toBe(false);
    expect(urlEstDuSite("https://user@axion-ia.com/fr/blog/x", SITE)).toBe(false);
    expect(urlEstDuSite("pas une url", SITE)).toBe(false);
  });
  it("seules les pages blog et actualités sont contrôlées", () => {
    expect(estUrlControlable(URL_PAGE, SITE)).toBe(true);
    expect(estUrlControlable(`${SITE}/fr/actualites/x`, SITE)).toBe(true);
    expect(estUrlControlable(`${SITE}/fr/villes/lyon`, SITE)).toBe(false);
  });
});

describe("controlerPageServie", () => {
  const reponse = (corps: string, status = 200) => new Response(corps, { status });
  const sitemapOk = `<urlset><url><loc>${URL_PAGE}</loc></url></urlset>`;

  it("n'appelle jamais un autre hôte", async () => {
    const fetchFn = vi.fn();
    const r = await controlerPageServie("https://evil.example/fr/blog/x", {
      siteUrl: SITE,
      fetchFn,
      attendre: async () => {},
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(r.ecarts.map((e) => e.code)).toEqual(["hote-refuse"]);
  });
  it("page conforme et au sitemap : aucun écart, lecture seule (GET)", async () => {
    const fetchFn = vi.fn(async (u: string | URL | Request) =>
      String(u).includes("sitemap") ? reponse(sitemapOk) : reponse(page()),
    );
    const r = await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn: fetchFn as unknown as typeof fetch,
      attendre: async () => {},
    });
    expect(r.ecarts).toEqual([]);
    for (const c of fetchFn.mock.calls) {
      expect(String(c[0]).startsWith(SITE)).toBe(true);
      expect(((c as unknown[])[1] as RequestInit | undefined)?.method ?? "GET").toBe("GET");
    }
  });
  it("HTTP 404 persistant : une relecture, puis écart avéré, pas d'analyse", async () => {
    const fetchFn = vi.fn(async () => reponse("", 404));
    const attendre = vi.fn(async () => {});
    const r = await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn: fetchFn as unknown as typeof fetch,
      attendre,
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(r.ecarts.map((e) => e.code)).toEqual(["http-statut"]);
    expect(r.ecarts.every(estEcartAlertable)).toBe(true);
  });
  it("404 transitoire : la relecture réussit, aucun écart", async () => {
    let n = 0;
    const fetchFn = vi.fn(async (u: string | URL | Request) => {
      if (String(u).includes("sitemap")) return reponse(sitemapOk);
      n += 1;
      return n === 1 ? reponse("", 404) : reponse(page());
    });
    const r = await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn: fetchFn as unknown as typeof fetch,
      attendre: async () => {},
    });
    expect(r.ecarts).toEqual([]);
  });
  it("5xx persistant : non concluant, jamais alertable", async () => {
    const fetchFn = vi.fn(async () => reponse("", 503));
    const r = await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn: fetchFn as unknown as typeof fetch,
      attendre: async () => {},
    });
    expect(r.ecarts.map((e) => e.code)).toEqual(["http-statut-transitoire"]);
    expect(r.ecarts.some(estEcartAlertable)).toBe(false);
  });
  it("budget de temps épuisé : aucun appel, écart non concluant", async () => {
    const fetchFn = vi.fn();
    const r = await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn,
      attendre: async () => {},
      budgetMs: 0,
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(r.ecarts.map((e) => e.code)).toEqual(["lecture-impossible"]);
    expect(r.ecarts.some(estEcartAlertable)).toBe(false);
  });
  it("chaque requête porte un délai maximal (signal)", async () => {
    const fetchFn = vi.fn(async (u: string | URL | Request) =>
      String(u).includes("sitemap") ? reponse(sitemapOk) : reponse(page()),
    );
    await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn: fetchFn as unknown as typeof fetch,
      attendre: async () => {},
    });
    for (const c of fetchFn.mock.calls) {
      expect(((c as unknown[])[1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
    }
  });
  it("canonique avec « / » final en plus : pas un écart", () => {
    expect(codes(page({ canonical: `${URL_PAGE}/` }))).not.toContain("canonique-differente");
  });
  it("absent du sitemap : une seconde lecture après attente, puis écart", async () => {
    const attendre = vi.fn(async () => {});
    const fetchFn = vi.fn(async (u: string | URL | Request) =>
      String(u).includes("sitemap") ? reponse("<urlset/>") : reponse(page()),
    );
    const r = await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn: fetchFn as unknown as typeof fetch,
      attendre,
    });
    expect(attendre).toHaveBeenCalledTimes(1);
    expect(r.ecarts.map((e) => e.code)).toEqual(["sitemap-absent"]);
  });
  it("redirection vers un autre hôte : refusée", async () => {
    const fetchFn = vi.fn(
      async () => new Response("", { status: 301, headers: { location: "https://evil.example/" } }),
    );
    const r = await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn: fetchFn as unknown as typeof fetch,
      attendre: async () => {},
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(r.ecarts.map((e) => e.code)).toEqual(["http-statut"]);
  });
  it("erreur réseau : écart, pas d'exception", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("boom");
    });
    const r = await controlerPageServie(URL_PAGE, {
      siteUrl: SITE,
      fetchFn: fetchFn as unknown as typeof fetch,
      attendre: async () => {},
    });
    expect(r.ecarts.map((e) => e.code)).toEqual(["lecture-impossible"]);
    expect(r.ecarts.some(estEcartAlertable)).toBe(false);
  });
});
