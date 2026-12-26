// Contenus retirés (article ou actualité ARCHIVÉ) : 410, avec la même page « Ressource retirée ».
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const traductions = vi.fn();
const historiques = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    articleTranslation: { findMany: (a: unknown) => traductions(a) },
    articleSlugHistory: { findMany: (a: unknown) => historiques(a) },
  },
}));
vi.mock("@/content/transversal", () => ({ getAllBlogSlugs: () => ["article-fichier"] }));
vi.mock("next-auth", () => ({
  default: () => ({ auth: (f: (r: unknown) => unknown) => (r: unknown) => f(r) }),
}));
vi.mock("next-intl/middleware", () => ({
  default: () => () =>
    new Response(null, { status: 200, headers: { "x-middleware-next": "1", "x-temoin": "oui" } }),
}));

import proxy from "@/proxy";
import { GET } from "@/app/api/interne/articles/retires/route";
import {
  marquerArticleRetire,
  reinitialiserArticlesRetires,
} from "@/lib/content/articles-retires-edge";

const corps = "blog/retire\nactualites/retire\nactualites/actu-retiree\n";
const liste = (texte = corps, statut = 200) =>
  vi.fn(async () => new Response(texte, { status: statut }));
const page = (status = 200) => new Response("page", { status, headers: { "x-temoin": "oui" } });

beforeEach(() => {
  reinitialiserArticlesRetires();
  traductions.mockReset().mockResolvedValue([]);
  historiques.mockReset().mockResolvedValue([]);
});
afterEach(() => vi.unstubAllGlobals());

describe("liste des adresses retirées", () => {
  it("ne prend que les contenus ARCHIVÉS déjà publiés (jamais un brouillon)", async () => {
    traductions.mockResolvedValue([{ slug: "retire" }]);
    const r = await GET();
    expect(await r.text()).toBe("blog/retire\nactualites/retire\n");
    expect(traductions.mock.calls[0]![0]).toMatchObject({
      where: { locale: "fr", article: { status: "archived", publishedAt: { not: null } } },
    });
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("garde la redirection prévue et la version fichier du blog", async () => {
    traductions.mockResolvedValue([{ slug: "renomme" }, { slug: "article-fichier" }]);
    historiques.mockResolvedValue([{ oldSlug: "renomme" }]);
    // « renomme » a une redirection ; « article-fichier » reste servi en 200 sous /blog.
    expect(await (await GET()).text()).toBe("actualites/article-fichier\n");
    expect(historiques.mock.calls[0]![0]).toMatchObject({
      where: { oldLocale: "fr", article: { status: "published" } },
    });
  });
});

describe("410 posé sur la page", () => {
  it.each(["/fr/blog/retire", "/fr/actualites/retire", "/fr/actualites/actu-retir%C3%A9e"])(
    "retiré : %s → 410, mêmes en-têtes, même page",
    async (chemin) => {
      const r = await marquerArticleRetire(chemin, "GET", page(), {
        fetchImpl: liste(`${corps}actualites/actu-retirée\n`),
      });
      expect(r.status).toBe(410);
      expect(r.headers.get("x-temoin")).toBe("oui");
      expect(await r.text()).toBe("page");
    },
  );

  it("publié, brouillon ou inconnu : la réponse reste le même objet", async () => {
    for (const chemin of ["/fr/blog/publie", "/fr/blog/inconnu", "/fr/actualites/brouillon"]) {
      const res = page();
      expect(await marquerArticleRetire(chemin, "GET", res, { fetchImpl: liste() })).toBe(res);
    }
  });

  it("ne lit pas la liste pour une autre adresse, un POST, ou une réponse non 200", async () => {
    const f = liste();
    for (const [chemin, methode, statut] of [
      ["/fr/blog", "GET", 200],
      ["/fr/blog/categorie/x", "GET", 200],
      ["/en/blog/retire", "GET", 200],
      ["/fr/blog/retire", "POST", 200],
      ["/fr/blog/retire", "GET", 307],
    ] as const) {
      const res = page(statut);
      expect(await marquerArticleRetire(chemin, methode, res, { fetchImpl: f })).toBe(res);
    }
    expect(f).not.toHaveBeenCalled();
  });

  it("liste injoignable : on laisse passer", async () => {
    const res = page();
    expect(
      await marquerArticleRetire("/fr/blog/retire", "GET", res, { fetchImpl: liste("", 500) }),
    ).toBe(res);
  });

  it("une seule lecture par minute", async () => {
    const f = liste();
    let t = 1_000;
    const deps = { fetchImpl: f, maintenant: () => t };
    await marquerArticleRetire("/fr/blog/retire", "GET", page(), deps);
    await marquerArticleRetire("/fr/blog/autre", "GET", page(), deps);
    expect(f).toHaveBeenCalledTimes(1);
    t += 60_001;
    await marquerArticleRetire("/fr/blog/retire", "GET", page(), deps);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe("branché dans le proxy", () => {
  it("retiré → 410, publié → 200", async () => {
    vi.stubGlobal("fetch", liste());
    const appeler = async (chemin: string) =>
      (await proxy(
        new NextRequest(`https://axion-ia.com${chemin}`),
        {} as Parameters<typeof proxy>[1],
      )) as Response;
    const retire = await appeler("/fr/blog/retire");
    expect(retire.status).toBe(410);
    expect(retire.headers.get("x-middleware-next")).toBe("1");
    expect((await appeler("/fr/blog/publie")).status).toBe(200);
  });
});
