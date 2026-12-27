// Articles de blog retirés (archivés, déjà publiés) : 410 autonome, jamais mis en cache.
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const traductions = vi.fn();
const historiques = vi.fn();
const redirections = vi.fn();
const transaction = vi.fn(async (lectures: Promise<unknown>[], _options?: unknown) =>
  Promise.all(lectures),
);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (l: Promise<unknown>[], o?: unknown) => transaction(l, o),
    articleTranslation: { findMany: (a: unknown) => traductions(a) },
    articleSlugHistory: { findMany: (a: unknown) => historiques(a) },
    seoRedirection: { findMany: (a: unknown) => redirections(a) },
  },
}));
vi.mock("@/content/transversal", () => ({ getAllBlogSlugs: () => ["article-fichier"] }));
vi.mock("next-auth", () => ({
  default: () => ({ auth: (f: (r: unknown) => unknown) => (r: unknown) => f(r) }),
}));
vi.mock("next-intl/middleware", () => ({
  default: () => () => new Response(null, { status: 200, headers: { "x-middleware-next": "1" } }),
}));

import proxy from "@/proxy";
import { GET } from "@/app/api/interne/articles/retires/route";
import {
  AGE_MAX_MS,
  TTL_MS,
  marquerArticleRetire,
  reinitialiserArticlesRetires,
} from "@/lib/content/articles-retires-edge";
import { reinitialiserRedirectionsSeo } from "@/lib/seo/redirections-edge";

const ligne = (slug: string, templateVariant: string | null = null) => ({
  slug,
  article: { templateVariant },
});
const liste = (texte = "blog/retire\n", statut = 200) =>
  vi.fn(async () => new Response(texte, { status: statut }));
const page = (status = 200) => new Response("page", { status });
const attendre = () => new Promise((r) => setTimeout(r, 0));

/** Une visite à l'instant `t`, puis fin de la relecture lancée en arrière-plan. */
async function visiter(
  fetchImpl: ReturnType<typeof liste>,
  t: number,
  chemin = "/fr/blog/retire",
  methode = "GET",
) {
  const r = marquerArticleRetire(chemin, methode, page(), { fetchImpl, maintenant: () => t });
  await attendre();
  return r as Response;
}

beforeEach(() => {
  reinitialiserArticlesRetires();
  reinitialiserRedirectionsSeo();
  transaction.mockClear();
  traductions.mockReset().mockResolvedValue([]);
  historiques.mockReset().mockResolvedValue([]);
  redirections.mockReset().mockResolvedValue([]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const appelerProxy = async (chemin: string) => {
  const r = (await proxy(
    new NextRequest(`https://axion-ia.com${chemin}`),
    {} as Parameters<typeof proxy>[1],
  )) as Response;
  await attendre();
  return r;
};

describe("liste des adresses retirées", () => {
  it("articles de blog archivés et déjà publiés seulement : ni brouillon, ni actualité", async () => {
    traductions.mockResolvedValue([ligne("retire")]);
    const r = await GET();
    expect(await r.text()).toBe("blog/retire\n");
    expect(traductions.mock.calls[0]![0]).toMatchObject({
      where: {
        locale: "fr",
        article: { status: "archived", publishedAt: { not: null }, isNews: false },
      },
    });
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("exclut renommé, fichier du blog, guide et slug à barre oblique", async () => {
    traductions.mockResolvedValue([
      ligne("renomme"),
      ligne("article-fichier"),
      ligne("guide-ia"),
      ligne("autre", "guide-long"),
      ligne("a/b"),
      ligne("retire"),
    ]);
    historiques.mockResolvedValue([{ oldSlug: "renomme" }]);
    expect(await (await GET()).text()).toBe("blog/retire\n");
  });

  it("un article fusionné (redirection active) garde sa 301 : jamais listé", async () => {
    traductions.mockResolvedValue([ligne("fusionne"), ligne("retire")]);
    redirections.mockResolvedValue([{ source: "/fr/blog/fusionne" }]);
    expect(await (await GET()).text()).toBe("blog/retire\n");
    expect(redirections.mock.calls[0]![0]).toMatchObject({ where: { etat: "active" } });
  });

  it("historique : seul le slug d'un article PUBLIÉ est exclu", async () => {
    const historique = [
      { oldSlug: "ancien-d-un-publie", statut: "published" },
      { oldSlug: "ancien-d-un-retire", statut: "archived" },
    ];
    // La doublure applique le filtre demandé : sans `status: "published"`, les deux sortiraient.
    historiques.mockImplementation(async (a: { where: { article?: { status?: string } } }) =>
      historique.filter((h) => [undefined, h.statut].includes(a.where.article?.status)),
    );
    traductions.mockResolvedValue([ligne("ancien-d-un-publie"), ligne("ancien-d-un-retire")]);
    expect(await (await GET()).text()).toBe("blog/ancien-d-un-retire\n");
  });

  it("une seule photographie de la base, les exclusions lues avant les archivés", async () => {
    await GET();
    expect(transaction.mock.calls[0]![1]).toEqual({ isolationLevel: "RepeatableRead" });
    const archives = traductions.mock.invocationCallOrder[0]!;
    expect(historiques.mock.invocationCallOrder[0]!).toBeLessThan(archives);
    expect(redirections.mock.invocationCallOrder[0]!).toBeLessThan(archives);
  });

  it.each([
    ["des archivés", traductions],
    ["de l'historique", historiques],
    ["des redirections", redirections],
  ])("base en panne (lecture %s) : la route échoue, jamais une liste vide", async (_n, lecture) => {
    lecture.mockRejectedValue(new Error("base injoignable"));
    await expect(GET()).rejects.toThrow("base injoignable");
  });

  it("au plus 2000 lignes", async () => {
    traductions.mockResolvedValue(Array.from({ length: 2_100 }, (_, i) => ligne(`a-${i}`)));
    expect((await (await GET()).text()).trim().split("\n")).toHaveLength(2_000);
  });
});

describe("410 autonome", () => {
  it("page en français, liens, noindex, jamais en cache, sans script", async () => {
    const f = liste("blog/retiré\n");
    await visiter(f, 1_000);
    const r = await visiter(f, 2_000, "/fr/blog/retir%C3%A9");
    expect(r.status).toBe(410);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const html = await r.text();
    expect(html).toContain("<title>Ressource retirée</title>");
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toContain('href="/fr/blog"');
    expect(html).toContain('href="/fr"');
    expect(html).not.toContain("<script");
  });

  it("HEAD : 410 sans corps", async () => {
    const f = liste();
    await visiter(f, 1_000);
    const r = await visiter(f, 2_000, "/fr/blog/retire", "HEAD");
    expect(r.status).toBe(410);
    expect(await r.text()).toBe("");
  });

  it("n'attend jamais la lecture : tant que rien n'est lu, on laisse passer", () => {
    const res = page();
    const jamais = vi.fn(() => new Promise<Response>(() => {}));
    expect(marquerArticleRetire("/fr/blog/retire", "GET", res, { fetchImpl: jamais })).toBe(res);
    expect(marquerArticleRetire("/fr/blog/retire", "GET", res, { fetchImpl: jamais })).toBe(res);
    expect(jamais).toHaveBeenCalledTimes(1);
  });

  it("une autre page lance la lecture : l'article retiré répond 410 dès sa 1re visite", async () => {
    const f = liste();
    expect((await visiter(f, 1_000, "/fr/a-propos")).status).toBe(200);
    expect((await visiter(f, 2_000)).status).toBe(410);
  });

  it("publié, brouillon, actualité, anglais : réponse inchangée", async () => {
    const f = liste();
    await visiter(f, 1_000);
    for (const c of [
      "/fr/blog/publie",
      "/fr/blog/brouillon",
      "/fr/actualites/retire",
      "/en/blog/retire",
      "/fr/blog",
    ])
      expect((await visiter(f, 2_000, c)).status).toBe(200);
  });

  it("POST ou réponse non 200 : ni 410, ni lecture", () => {
    const f = liste();
    for (const [methode, statut] of [
      ["POST", 200],
      ["GET", 307],
    ] as const) {
      const res = page(statut);
      expect(marquerArticleRetire("/fr/blog/retire", methode, res, { fetchImpl: f })).toBe(res);
    }
    expect(f).not.toHaveBeenCalled();
  });

  it("remise en ligne : plus de 410 après la relecture", async () => {
    await visiter(liste(), 1_000);
    const videe = liste("");
    // La visite qui déclenche la relecture répond encore avec l'ancienne liste.
    expect((await visiter(videe, 1_000 + TTL_MS)).status).toBe(410);
    expect((await visiter(videe, 2_000 + TTL_MS)).status).toBe(200);
    expect(videe).toHaveBeenCalledTimes(1);
  });

  it("panne après une liste valide : gardée 5 minutes, puis plus de 410", async () => {
    await visiter(liste(), 1_000);
    const panne = liste("", 503);
    expect((await visiter(panne, 1_000 + AGE_MAX_MS)).status).toBe(410);
    expect((await visiter(panne, 1_001 + AGE_MAX_MS)).status).toBe(200);
  });

  it.each(["<html>erreur</html>", "actualites/retire\n", "blog/autre\nactualites/x\n"])(
    "réponse invalide (%s) : la liste en mémoire n'est pas remplacée",
    async (texte) => {
      await visiter(liste(), 1_000);
      await visiter(liste(texte), 1_000 + TTL_MS);
      expect((await visiter(liste(texte), 2_000 + TTL_MS)).status).toBe(410);
    },
  );
});

describe("branché dans le proxy", () => {
  it("retiré → 410 autonome, publié → 200", async () => {
    vi.stubGlobal("fetch", liste());
    await appelerProxy("/fr/a-propos");
    const retire = await appelerProxy("/fr/blog/retire");
    expect(retire.status).toBe(410);
    expect(retire.headers.get("x-middleware-next")).toBeNull();
    expect(retire.headers.get("cache-control")).toBe("private, no-store");
    expect((await appelerProxy("/fr/blog/publie")).status).toBe(200);
  });

  it("adresse redirigée ET présente dans la liste des retirés : 301, jamais 410", async () => {
    const f = vi.fn(async (url: string) =>
      url.includes("redirections")
        ? new Response("/fr/blog/retire\t/fr/blog/nouveau\n")
        : new Response("blog/retire\nblog/temoin\n"),
    );
    vi.stubGlobal("fetch", f);
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    await appelerProxy("/fr/a-propos");
    // Témoin : la liste des retirés est bien en mémoire.
    expect((await appelerProxy("/fr/blog/temoin")).status).toBe(410);
    const r = await appelerProxy("/fr/blog/retire");
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe("https://axion-ia.com/fr/blog/nouveau");
  });

  it("base en panne : la route échoue et le proxy ne renvoie aucun 410", async () => {
    traductions.mockRejectedValue(new Error("base injoignable"));
    // Comme Next : une route qui lève répond 500.
    const route = vi.fn(async () => {
      try {
        return await GET();
      } catch {
        return new Response("Internal Server Error", { status: 500 });
      }
    });
    vi.stubGlobal("fetch", route);
    await appelerProxy("/fr/a-propos");
    expect((await appelerProxy("/fr/blog/retire")).status).toBe(200);
    expect((await appelerProxy("/fr/blog/retire")).status).toBe(200);
    expect(route).toHaveBeenCalled();
    expect(traductions).toHaveBeenCalled();
  });
});
