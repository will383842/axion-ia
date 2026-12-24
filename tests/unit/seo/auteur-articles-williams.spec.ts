// @vitest-environment node

/**
 * Décision de Williams (02/12/2026) : les articles du blog ne sont plus signés par la
 * persona « Manon » ; l'auteur est Williams Jullin, dans le JSON-LD ET dans la signature
 * visible. Et les articles du blog figurent dans /llms.txt et /llms-full.txt, générés depuis
 * la même source que le sitemap des articles.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sitemap: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/app/sitemap", () => ({ default: mocks.sitemap }));
vi.mock("@/lib/prisma", () => ({
  prisma: { articleTranslation: { findMany: mocks.findMany } },
}));
vi.mock("@/lib/seo", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  SITE_URL: "https://axion-ia.com",
}));

import {
  buildBlogPostingEquipeJsonLd,
  buildHowToJsonLd,
  buildNewsArticleJsonLd,
} from "@/lib/seo-content-gen-factories";
import { AUTEUR_ARTICLE, auteurArticleJsonLd, slugAuteurArticle } from "@/lib/blog/auteur-article";
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import { ArticleFaq } from "@/components/content-gen/ArticleFaq";
import { BRAND, FOUNDER, FOUNDER_PERSON_ID } from "@/lib/brand";
import { articlesBlogPourLlms, resumeCourt, sectionBlogLlms } from "../../../src/app/_llms/blog";

const RACINE = path.resolve(__dirname, "../../..");
const lire = (p: string) => readFileSync(path.join(RACINE, p), "utf8");

describe("JSON-LD du BlogPosting : l'auteur est Williams Jullin", () => {
  const ld = buildBlogPostingEquipeJsonLd({
    title: "Un article",
    description: "Un résumé",
    slug: "un-article",
    locale: "fr",
    publishedAt: "2026-11-01",
    updatedAt: "2026-11-02",
    urlSegment: "blog",
    auteur: auteurArticleJsonLd(),
  });

  it("author est un Person nommé, avec l'URL de sa fiche et ses profils sociaux en sameAs", () => {
    expect(ld["@type"]).toBe("BlogPosting");
    expect(ld["author"]).toMatchObject({
      "@type": "Person",
      name: "Williams Jullin",
      url: `${BRAND.url}/fr/equipe/williams`,
      sameAs: [...FOUNDER.profilsSociaux],
    });
  });

  it("aucune trace de la persona dans le JSON-LD de l'article", () => {
    expect(JSON.stringify(ld).toLowerCase()).not.toContain("manon");
    expect(ld["creator"]).toBeUndefined();
  });

  it("aucun drapeau « généré par IA » dans le JSON-LD", () => {
    expect("aiGenerated" in ld).toBe(false);
    expect(ld["additionalType"]).toBeUndefined();
  });
});

describe("signature visible", () => {
  it("le slug d'auteur de Williams est celui de sa fiche, les autres signatures sont inchangées", () => {
    expect(AUTEUR_ARTICLE.nom).toBe("Williams Jullin");
    expect(slugAuteurArticle("Williams Jullin")).toBe("williams");
    expect(slugAuteurArticle("Will")).toBe("will");
  });

  it("la page article, les gabarits et la carte catégorie ne signent plus « Manon »", () => {
    const fichiers = [
      "src/app/[locale]/blog/[slug]/page.tsx",
      "src/app/[locale]/blog/categorie/[slug]/page.tsx",
      "src/app/[locale]/blog/feed.xml/route.ts",
      "src/components/article-v2/gabarits/GabaritChiffres.tsx",
      "src/components/article-v2/gabarits/GabaritFaq.tsx",
      "src/components/article-v2/gabarits/GabaritAnalyse.tsx",
    ];
    for (const f of fichiers) {
      const src = lire(f);
      expect(src, f).not.toMatch(/author:\s*"Manon"|authorName="Manon"|getManon/);
    }
    const loader = lire("src/server/content-gen/blog/loader.ts");
    expect(loader).not.toMatch(/author:\s*(?:a\.author\?\.name \?\? )?"Manon"/);
  });
});

describe("301 de l'ancienne URL d'auteur du personnage", () => {
  const config = lire("src/lib/redirections/regles-next.ts");
  it.each(["/:locale(fr|en)/blog/auteur/manon", "/:locale(fr|en)/blog/author/manon"])(
    "%s → fiche de Williams Jullin",
    (source) => {
      const i = config.indexOf(`source: "${source}"`);
      expect(i, source).toBeGreaterThan(-1);
      const bloc = config.slice(i, i + 160);
      expect(bloc).toContain('destination: "/fr/equipe/williams"');
      expect(bloc).toContain("statusCode: 301");
    },
  );

  it("la fiche de la persona n'est pas supprimée", () => {
    expect(() => lire("src/app/[locale]/equipe/[slug]/page.tsx")).not.toThrow();
  });
});

describe("llms.txt et llms-full.txt : section Blog", () => {
  beforeEach(() => {
    delete process.env["DATABASE_URL"];
    mocks.sitemap.mockResolvedValue([
      { url: "https://axion-ia.com/fr/blog/ancien", lastModified: "2026-10-01" },
      { url: "https://axion-ia.com/fr/blog/recent", lastModified: "2026-11-20" },
      { url: "https://axion-ia.com/fr/blog/categorie/ia", lastModified: "2026-11-25" },
      { url: "https://axion-ia.com/fr/guides/guide-x", lastModified: "2026-11-25" },
    ]);
    mocks.findMany.mockResolvedValue([
      {
        slug: "ancien",
        title: "Article [ancien]",
        excerpt: "Résumé ancien.",
        metaDescription: null,
      },
      { slug: "recent", title: "Article récent", excerpt: null, metaDescription: "Méta récente." },
    ]);
  });

  it("liste les articles du sitemap blog (pas les taxonomies), du plus récent au plus ancien", async () => {
    const a = await articlesBlogPourLlms();
    expect(a.map((x) => x.url)).toEqual([
      "https://axion-ia.com/fr/blog/recent",
      "https://axion-ia.com/fr/blog/ancien",
    ]);
    const section = sectionBlogLlms(a, "https://axion-ia.com");
    expect(section).toContain("## Blog");
    expect(section).toContain(
      "- [Article récent](https://axion-ia.com/fr/blog/recent): Méta récente.",
    );
    expect(section).toContain(
      "- [Article ancien](https://axion-ia.com/fr/blog/ancien): Résumé ancien.",
    );
  });

  it("mode court : 12 titres de 110 caractères restent sous 3 200 caractères", () => {
    const titre = `${"Intelligence artificielle en entreprise ".repeat(4)}`.slice(0, 110).trim();
    const douze = Array.from({ length: 14 }, (_, i) => ({
      titre: `${titre} ${i}`,
      url: `https://axion-ia.com/fr/blog/article-${i}`,
      resume: "Un résumé assez long pour être coupé en mode court, sur plusieurs mots utiles.",
    }));
    const section = sectionBlogLlms(douze, "https://axion-ia.com", true);
    expect(section.length).toBeLessThan(3200);
    expect(
      (section.match(/^- \[[^\]]+\]\(https:\/\/axion-ia\.com\/fr\/blog\/article-/gm) ?? []).length,
    ).toBe(12);
    expect(section).toContain("…");
  });

  it("section vide sans article, et au build stub", async () => {
    expect(sectionBlogLlms([], "https://axion-ia.com")).toBe("");
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await articlesBlogPourLlms()).toEqual([]);
  });

  it("une base muette ne fait jamais échouer le fichier", async () => {
    mocks.sitemap.mockRejectedValue(new Error("db down"));
    expect(await articlesBlogPourLlms()).toEqual([]);
  });

  it("le résumé est court et sur une ligne", () => {
    const r = resumeCourt(`ligne un\n\nligne deux ${"mot ".repeat(100)}`);
    expect(r.length).toBeLessThanOrEqual(180);
    expect(r).not.toContain("\n");
  });

  it("les deux routes branchent la section Blog", () => {
    for (const f of ["src/app/_llms/llms-txt-court.ts", "src/app/llms-full.txt/route.ts"]) {
      const src = lire(f);
      expect(src, f).toContain("articlesBlogPourLlms");
      expect(src, f).toContain("${sectionBlog}");
    }
  });

  it("la source est le builder du sitemap des articles, sans liste en dur", () => {
    const src = lire("src/app/_llms/blog.ts");
    expect(src).toContain('sitemap({ id: Promise.resolve("blog"), strict })');
  });
});

describe("guides et actualités : signés Williams Jullin", () => {
  const base = {
    title: "T",
    description: "D",
    slug: "s",
    locale: "fr" as const,
    publishedAt: "2026-01-01",
    updatedAt: "2026-01-02",
  };

  it("NewsArticle : Person complet, plus de creator ni de renvoi à la fiche de la persona", () => {
    const ld = buildNewsArticleJsonLd({ ...base, auteur: auteurArticleJsonLd() });
    expect(ld["author"]).toMatchObject({
      "@id": FOUNDER_PERSON_ID,
      sameAs: [...FOUNDER.profilsSociaux],
    });
    expect(ld["creator"]).toBeUndefined();
    const txt = JSON.stringify(ld);
    expect(txt.toLowerCase()).not.toContain("manon");
    expect(ld["usageInfo"]).toContain("/transparence");
  });

  it("HowTo : même auteur", () => {
    const ld = buildHowToJsonLd({ ...base, name: "N", steps: [], auteur: auteurArticleJsonLd() });
    expect(ld["author"]).toMatchObject({ "@type": "Person", name: FOUNDER.fullName });
    expect(JSON.stringify(ld).toLowerCase()).not.toContain("manon");
  });

  it("l'avis d'IA renvoie à /transparence, jamais à la fiche de la persona", () => {
    const ld = buildNewsArticleJsonLd({ ...base, auteur: auteurArticleJsonLd() });
    expect(ld["disambiguatingDescription"]).toContain("/transparence");
    expect(ld["disambiguatingDescription"]).not.toContain("equipe/manon");
  });

  it("la signature visible est celle du fondateur", () => {
    expect(bylineAuteurArticle("fr")).toMatchObject({
      nom: "Williams Jullin",
      href: "/equipe/williams",
    });
  });

  it("les pages guides et actualités et leurs gabarits ne lisent plus la persona", () => {
    for (const f of [
      "src/app/[locale]/guides/[slug]/page.tsx",
      "src/app/[locale]/actualites/[slug]/page.tsx",
      "src/components/article-v2/gabarits/GabaritGuidePilier.tsx",
      "src/components/article-v2/gabarits/GabaritActualite.tsx",
    ]) {
      expect(lire(f), f).not.toMatch(/Manon|manon/);
    }
  });
});

describe("FAQPage : l'auteur est le fondateur, jamais la persona", () => {
  it("<ArticleFaq> rendu : le JSON-LD ne contient pas « manon » et renvoie au fondateur", () => {
    const html = renderToStaticMarkup(
      createElement(ArticleFaq, {
        items: [{ question: "Combien ça coûte ?", answer: "<p>Entre deux et cinq jours.</p>" }],
        locale: "fr",
        variante: "v2",
      }),
    );
    const ld = html.match(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? "";
    expect(ld).toContain("FAQPage");
    expect(ld.toLowerCase()).not.toContain("manon");
    expect(ld).toContain(FOUNDER_PERSON_ID);
  });

  it("actualités : metadata et flux RSS signent le fondateur", () => {
    expect(lire("src/app/[locale]/actualites/[slug]/page.tsx")).toContain(
      "authors: [founderUrl()]",
    );
    const feed = lire("src/app/[locale]/actualites/feed.xml/route.ts");
    expect(feed).toContain("const creator = FOUNDER.fullName;");
    expect(feed).not.toContain("row.author?.name");
  });
});
