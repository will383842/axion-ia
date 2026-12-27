/**
 * Plan de site : aucune page `noindex` dans `pages.xml`, aucune fiche d'équipe dans deux plans,
 * et les vues `?module=` du plan d'images restent celles que la galerie indexe.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ avis: false, membres: vi.fn() }));

vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => h.avis }));
vi.mock("@/server/content-gen/blog/category-loader", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/blog/category-loader")>()),
  getBlogCategoryCounts: async () => ({ formation: 1 }),
}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/i18n/navigation", () => ({
  Link: () => null,
  redirect: () => undefined,
  usePathname: () => "/",
  useRouter: () => ({}),
  getPathname: () => "/",
}));
vi.mock("@/lib/equipe/collaborateurs", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/collaborateurs")>()),
  listPublishedMembers: h.membres,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    // La base a du contenu : sans actualité ni article, les deux hubs passent en `noindex`.
    article: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      count: vi.fn(async () => 1),
    },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
  },
}));

import sitemap from "@/app/sitemap";
import { GET as planEquipe } from "@/app/sitemaps/equipe.xml/route";
import { buildQueryString, vueIndexable, type Filters } from "@/app/[locale]/galerie/filtres";
import { indexable } from "@/lib/equipe/__fixtures__/hub-type";
import { cheminsVuesIndexables } from "@/lib/galerie/vues-indexables";

const chemins = async (): Promise<string[]> =>
  (await sitemap({ id: Promise.resolve("pages") })).map((e) => new URL(e.url).pathname);

const cheminsEquipe = async (): Promise<string[]> => {
  const xml = await (await planEquipe()).text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
};

beforeEach(() => {
  h.avis = false;
  h.membres.mockReset().mockResolvedValue([indexable({ slug: "camille" })]);
});

describe("avis éteints : les sous-pages en noindex sortent du plan", () => {
  it.each(["/fr/avis", "/fr/avis/charte", "/fr/avis/deposer"])("%s hors plan", async (p) => {
    expect(await chemins()).not.toContain(p);
  });

  it.each(["/fr/avis", "/fr/avis/charte", "/fr/avis/deposer"])(
    "%s au plan dès que les avis sont allumés",
    async (p) => {
      h.avis = true;
      expect(await chemins()).toContain(p);
    },
  );
});

describe("fiches d'équipe : un seul plan", () => {
  it("chaque fiche est dans equipe.xml, aucune dans pages.xml ; le hub reste dans pages.xml", async () => {
    const pages = await chemins();
    const equipe = await cheminsEquipe();
    expect(equipe).toEqual(expect.arrayContaining(["/fr/equipe/williams", "/fr/equipe/camille"]));
    expect(pages.filter((p) => equipe.includes(p))).toEqual([]);
    expect(pages).toContain("/fr/equipe");
  });
});

describe("pages.xml : aucune page que le code déclare noindex", () => {
  it("la balise robots de chaque page statique du plan permet l'indexation", async () => {
    const app = join(process.cwd(), "src/app/[locale]");
    const fautives: string[] = [];
    let lues = 0;
    for (const chemin of await chemins()) {
      const reste = chemin.replace(/^\/fr\/?/, "");
      const fichier = join(app, reste, "page.tsx");
      if (!existsSync(fichier)) continue;
      const page = (await import(/* @vite-ignore */ fichier)) as {
        metadata?: { robots?: unknown };
        generateMetadata?: (p: unknown) => Promise<{ robots?: unknown }>;
      };
      const meta = page.generateMetadata
        ? await page.generateMetadata({
            params: Promise.resolve({ locale: "fr" }),
            searchParams: Promise.resolve({}),
          })
        : page.metadata;
      lues += 1;
      const robots = meta?.robots as string | { index?: boolean } | null | undefined;
      const noindex =
        typeof robots === "string" ? robots.includes("noindex") : robots?.index === false;
      if (noindex) fautives.push(chemin);
    }
    expect(fautives).toEqual([]);
    // Garde contre un test qui ne lirait rien.
    expect(lues).toBeGreaterThan(40);
  }, 180_000);
});

describe("plan d'images : les vues `?module=` annoncées sont canoniques et indexables", () => {
  it("chaque vue annoncée s'indexe et se désigne elle-même", () => {
    const vues = cheminsVuesIndexables();
    expect(vues.length).toBeGreaterThan(0);
    for (const vue of vues) {
      const filtres = Object.fromEntries(new URLSearchParams(vue)) as Filters;
      expect(vueIndexable(filtres), vue).toBe(true);
      expect(buildQueryString(filtres, 1), vue).toBe(vue);
    }
  });
});
