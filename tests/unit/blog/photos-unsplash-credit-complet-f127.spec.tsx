/**
 * F127 : une photo Unsplash sans crédit complet (nom ET lien) n'est pas affichée ni déclarée
 * au sitemap image ; les images qui ne viennent pas d'Unsplash ne changent pas.
 * Une seule règle : `photoAffichable` (src/lib/images/photo-unsplash.ts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany, findManyTr } = vi.hoisted(() => ({ findMany: vi.fn(), findManyTr: vi.fn() }));

vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (p: { href: string; children?: unknown }) => <a href={p.href}>{p.children as never}</a>,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { article: { findMany }, articleTranslation: { findMany: findManyTr } },
}));
vi.mock("@/server/content-gen/quality/controle-cas-io", () => ({
  slugsCasNonConformes: async () => new Set<string>(),
}));

import { ArticleCard } from "@/components/marketing/ArticleCard";
import { CategoryArticleCard } from "@/components/blog/CategoryArticleCard";
import { GET } from "@/app/sitemap-images-blog.xml/route";

const PHOTO = "https://images.unsplash.com/photo-1523?ixid=1&w=1080&auto=format";
const LOCAL = "/images/blog/ancienne.jpg";
const props = { href: "/blog/a", title: "T", excerpt: "E", imageUrl: PHOTO, imageAlt: "alt" };

describe("ArticleCard : le lien du photographe est exigé avec le nom", () => {
  it("nom seul : illustration de rubrique, pas de photo", () => {
    const html = renderToStaticMarkup(<ArticleCard {...props} photographerName="Jane Doe" />);
    expect(html).not.toContain("images.unsplash.com");
    expect(html).not.toContain("Jane Doe");
  });
  it("lien seul ou lien hors Unsplash : illustration", () => {
    for (const photographerUrl of ["https://unsplash.com/@jane", "https://exemple.fr/jane"]) {
      const html = renderToStaticMarkup(
        <ArticleCard
          {...props}
          {...(photographerUrl.includes("exemple") ? { photographerName: "Jane" } : {})}
          photographerUrl={photographerUrl}
        />,
      );
      expect(html).not.toContain("images.unsplash.com");
    }
  });
  it("nom ET lien : photo et crédit", () => {
    const html = renderToStaticMarkup(
      <ArticleCard
        {...props}
        photographerName="Jane Doe"
        photographerUrl="https://unsplash.com/@jane"
      />,
    );
    expect(html).toContain("images.unsplash.com");
    expect(html).toContain("Photo : Jane Doe sur Unsplash");
  });
  it("image qui ne vient pas d'Unsplash : inchangée, sans crédit", () => {
    const html = renderToStaticMarkup(<ArticleCard {...props} imageUrl={LOCAL} />);
    expect(html).toContain(`src="${LOCAL}"`);
  });
});

describe("liste des actualités : charge et transmet le lien du photographe", () => {
  const s = readFileSync(path.join(process.cwd(), "src/app/[locale]/actualites/page.tsx"), "utf8");
  it("sélectionne featuredImagePhotographerUrl et le passe à la carte", () => {
    expect(s).toContain("featuredImagePhotographerUrl: true");
    expect(s).toMatch(/photographerUrl: item\.photographerUrl/);
  });
});

describe("hub des guides et pages catégorie : le lien du photographe arrive à la carte", () => {
  const lire = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
  it("guides : sans ce lien, toutes les photos du hub disparaîtraient", () => {
    expect(lire("src/server/content-gen/guides/loader.ts")).toMatch(
      /photographerUrl: a\.featuredImagePhotographerUrl/,
    );
    expect(lire("src/app/[locale]/guides/page.tsx")).toContain(
      "photographerUrl: g.photographerUrl",
    );
  });
  it("catégorie : carte à la une, liste et filtre", () => {
    const page = lire("src/app/[locale]/blog/categorie/[slug]/page.tsx");
    expect(page).toContain("photographerUrl={featured.photographerUrl ?? null}");
    expect(page).toContain("photographerUrl: p.photographerUrl ?? null");
    expect(lire("src/components/blog/CategoryArticlesFilter.tsx")).toContain(
      "photographerUrl={p.photographerUrl ?? null}",
    );
  });
  it("CategoryArticleCard : nom seul = illustration", () => {
    const html = renderToStaticMarkup(
      <CategoryArticleCard {...props} photographerName="Jane Doe" />,
    );
    expect(html).not.toContain("images.unsplash.com");
  });
});

describe("sitemap images du blog : n'annonce que ce que la page affiche", () => {
  const rowBase = {
    category: { slug: "blog-audits-ia" },
    featuredImageAltFr: null,
    publishedAt: new Date("2026-12-01"),
    templateVariant: null,
    translations: [{ slug: "mon-article", title: "T", updatedAt: new Date("2026-12-02") }],
  };
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
    findMany.mockReset();
    findManyTr.mockReset().mockResolvedValue([]);
  });
  async function xml(rows: unknown[]): Promise<string> {
    findMany.mockResolvedValue(rows);
    return (await GET()).text();
  }
  it("photo Unsplash sans crédit complet : illustration de rubrique, pas la photo", async () => {
    const out = await xml([
      {
        ...rowBase,
        featuredImage: PHOTO,
        featuredImagePhotographerName: "Jane",
        featuredImagePhotographerUrl: null,
      },
    ]);
    expect(out).toContain("/fr/");
    expect(out).not.toContain("images.unsplash.com");
    expect(out).toContain("<image:loc>");
  });
  it("photo Unsplash au crédit complet : annoncée", async () => {
    const out = await xml([
      {
        ...rowBase,
        featuredImage: PHOTO,
        featuredImagePhotographerName: "Jane",
        featuredImagePhotographerUrl: "https://unsplash.com/@jane",
      },
    ]);
    expect(out).toContain("images.unsplash.com");
  });
  it("image locale : annoncée comme avant, sans crédit", async () => {
    const out = await xml([
      {
        ...rowBase,
        featuredImage: LOCAL,
        featuredImagePhotographerName: null,
        featuredImagePhotographerUrl: null,
      },
    ]);
    expect(out).toContain(LOCAL);
  });
  it("actualités : même règle", async () => {
    findMany.mockResolvedValue([]);
    findManyTr.mockResolvedValue([
      {
        slug: "une-actu",
        updatedAt: new Date("2026-12-02"),
        article: {
          featuredImage: PHOTO,
          featuredImagePhotographerName: "Jane",
          featuredImagePhotographerUrl: null,
          publishedAt: new Date("2026-12-01"),
          category: { slug: "blog-audits-ia" },
        },
      },
    ]);
    const out = await (await GET()).text();
    expect(out).toContain("/fr/actualites/une-actu");
    expect(out).not.toContain("images.unsplash.com");
  });
});

describe("pages article : même règle déjà appliquée (verrou de source)", () => {
  const lire = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
  for (const f of [
    "src/app/[locale]/blog/[slug]/page.tsx",
    "src/app/[locale]/actualites/[slug]/page.tsx",
    "src/app/[locale]/actualites/[slug]/_v2027/Corps.tsx",
  ]) {
    it(`${f} affiche la photo par photoAffichable`, () => {
      expect(lire(f)).toMatch(/photoAffichable\(/);
    });
  }
  it("actualités : le JSON-LD ne déclare pas une photo sans crédit complet", () => {
    for (const f of [
      "src/app/[locale]/actualites/[slug]/page.tsx",
      "src/app/[locale]/actualites/[slug]/_v2027/Corps.tsx",
    ]) {
      expect(lire(f)).toMatch(/photoAffichable\(imageDeclaree,/);
    }
  });
});
