/**
 * Cohérence plan ↔ page (audit Search Console du 07/12/2026, lot V1-4) :
 *  - toute URL du plan d'images du blog est dans le plan blog ;
 *  - aucune URL `noindex` dans `pages.xml` (règle générale, pas un cas par cas) ;
 *  - le plan carrières ne liste ni offre fermée ni offre redirigée.
 * Seuls Prisma et le contrôle des études de cas sont mockés ; le reste du graphe est réel.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";

const { articleFindMany, jobOfferFindMany, casMasques } = vi.hoisted(() => ({
  articleFindMany: vi.fn(),
  jobOfferFindMany: vi.fn(),
  casMasques: { value: new Set<string>() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: articleFindMany, findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
    jobOffer: { findMany: jobOfferFindMany },
  },
}));
vi.mock("@/server/content-gen/quality/controle-cas-io", () => ({
  slugsCasNonConformes: async () => casMasques.value,
}));

import sitemap from "../sitemap";
import { GET as imagesBlog } from "../sitemap-images-blog.xml/route";
import { GET as carrieres } from "../sitemap-carrieres.xml/route";
import { SITE_URL } from "@/lib/seo";
import { routing } from "@/i18n/routing";
import { REFONTE } from "@/lib/refonte/pages";
import {
  INDEXABILITE_PAGES_STATIQUES,
  articleEstAuPlanBlog,
  pageLivresIndexable,
  pageStatiqueAuPlan,
} from "@/lib/seo/indexabilite-plan";
import { SLUGS_OFFRES_REDIRIGEES } from "@/lib/careers/job-offers";

const ARTICLES = [
  { slug: "article-normal", variant: null },
  { slug: "etude-cas-banlieue", variant: null },
  { slug: "guide-complet", variant: null },
  { slug: "pilier", variant: "guide-pilier" },
  { slug: "glossaire/mal-forme", variant: null },
];

function ligne(a: (typeof ARTICLES)[number]) {
  return {
    featuredImage: "/img/x.jpg",
    featuredImageAltFr: "alt",
    updatedAt: new Date("2026-11-01"),
    publishedAt: new Date("2026-10-01"),
    templateVariant: a.variant,
    translations: [{ slug: a.slug, title: a.slug }],
  };
}

function locs(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
}

beforeEach(() => {
  articleFindMany.mockReset();
  jobOfferFindMany.mockReset();
  casMasques.value = new Set(["etude-cas-banlieue"]);
});

describe("plan d'images du blog ⊂ plan blog", () => {
  it("n'émet aucune étude de cas masquée ni slug mal formé, et route les guides", async () => {
    articleFindMany.mockImplementation(async (arg: { select?: Record<string, unknown> }) =>
      arg.select && "featuredImage" in arg.select
        ? ARTICLES.map(ligne)
        : ARTICLES.map((a) => ({
            publishedAt: new Date("2026-10-01"),
            updatedAt: new Date("2026-11-01"),
            templateVariant: a.variant,
            translations: [{ slug: a.slug }],
          })),
    );
    const imagesXml = await (await imagesBlog()).text();
    const planBlog = (await sitemap({ id: Promise.resolve("blog"), strict: true })).map(
      (e) => e.url,
    );
    const urlsImages = locs(imagesXml);
    expect(urlsImages.length).toBeGreaterThan(0);
    for (const u of urlsImages) expect(planBlog).toContain(u);
    expect(urlsImages.join(" ")).not.toContain("etude-cas-banlieue");
    expect(urlsImages.join(" ")).not.toContain("mal-forme");
    expect(urlsImages).toContain(`${SITE_URL}/fr/guides/pilier`);
  });

  it("interroge la base avec le même filtre que le plan blog", async () => {
    articleFindMany.mockResolvedValue([]);
    await imagesBlog();
    await sitemap({ id: Promise.resolve("blog") });
    const [images, blog] = articleFindMany.mock.calls.map((c) => c[0].where);
    expect(images).toMatchObject(blog);
  });

  it("articleEstAuPlanBlog refuse cas masqué et slug à slash", () => {
    expect(articleEstAuPlanBlog("a", new Set())).toBe(true);
    expect(articleEstAuPlanBlog("a", new Set(["a"]))).toBe(false);
    expect(articleEstAuPlanBlog("a/b", new Set())).toBe(false);
  });
});

describe("pages.xml : aucune page noindex (règle générale)", () => {
  it("chaque clé gardée par le registre disparaît du plan quand sa règle dit non", async () => {
    const pages = (await sitemap({ id: Promise.resolve("pages") })).map((e) => e.url);
    for (const cle of Object.keys(INDEXABILITE_PAGES_STATIQUES)) {
      expect(Object.keys(routing.pathnames)).toContain(cle);
      const present = pages.some((u) => u.endsWith(`/fr${cle}`));
      expect(present).toBe(pageStatiqueAuPlan(cle));
    }
  });

  it("/fr/plan-du-site est au plan maintenant que la clé REFONTE est allumée", async () => {
    const pages = (await sitemap({ id: Promise.resolve("pages") })).map((e) => e.url);
    expect(REFONTE.pages["plan-du-site"] as string).toBe("nouvelle");
    expect(pageStatiqueAuPlan("/plan-du-site")).toBe(true);
    expect(pages.some((u) => u.includes("/fr/plan-du-site"))).toBe(true);
    expect(pages.some((u) => u.includes("/en/plan-du-site"))).toBe(false);
  });

  it("/fr/livres est absent du plan tant qu'aucun livre n'est en vente", async () => {
    const pages = (await sitemap({ id: Promise.resolve("pages") })).map((e) => e.url);
    expect(pageLivresIndexable()).toBe(false);
    expect(pages.some((u) => u.includes("/fr/livres"))).toBe(false);
  });
});

describe("plan carrières", () => {
  const base = {
    updatedAt: new Date("2026-11-01"),
    validThrough: null,
    filledAt: null,
    indexationTier: "tier_1_indexable",
  };

  it("ne liste que les offres publiées, non pourvues, non expirées, sans redirection", async () => {
    jobOfferFindMany.mockResolvedValue([
      { ...base, slug: "offre-ouverte", status: "published" },
      { ...base, slug: "charge-subventions", status: "published" },
      { ...base, slug: "business-developer-ia", status: "published" },
      { ...base, slug: "offre-expiree", status: "published", validThrough: new Date("2020-01-01") },
    ]);
    const urls = locs(await (await carrieres()).text());
    expect(urls).toContain(`${SITE_URL}/fr/carrieres/offre-ouverte`);
    expect(urls.filter((u) => u.includes("/carrieres/")).length).toBe(1);
    // Statut, pourvue et palier sont filtrés par la requête (le mock ne l'exécute pas).
    expect(jobOfferFindMany.mock.calls.at(-1)?.[0]).toMatchObject({
      where: { status: "published", filledAt: null, indexationTier: "tier_1_indexable" },
    });
  });

  it("un vivier (offre non explicitement ouverte) reste au plan : page 200 et indexable", async () => {
    jobOfferFindMany.mockResolvedValue([
      { ...base, slug: "offre-ouverte", status: "published" },
      { ...base, slug: "offre-vivier", status: "published" },
    ]);
    const urls = locs(await (await carrieres()).text());
    expect(urls).toContain(`${SITE_URL}/fr/carrieres/offre-ouverte`);
    expect(urls).toContain(`${SITE_URL}/fr/carrieres/offre-vivier`);
  });

  it("SLUGS_OFFRES_REDIRIGEES égale EXACTEMENT les offres redirigées par next.config.ts", () => {
    const config = readFileSync(join(process.cwd(), "src/lib/redirections/regles-next.ts"), "utf8");
    const redirigees = new Set<string>();
    // Sources de la page d'une offre (ni `/postuler`, ni autre suffixe) : forme littérale ou groupe `:slug(a|b)`.
    const re = /"(?:\/:locale\(fr\|en\))?\/carrieres\/(?::slug\(([^)]+)\)|([a-z0-9-]+))"/g;
    for (const m of config.replace(/\s+/g, " ").matchAll(re)) {
      if (m[1]) for (const s of m[1].split("|")) redirigees.add(s);
      else redirigees.add(m[2]!);
    }
    expect([...redirigees].sort()).toEqual([...SLUGS_OFFRES_REDIRIGEES].sort());
  });
});
