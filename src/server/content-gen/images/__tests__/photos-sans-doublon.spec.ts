/**
 * Images répétées sur le blog : la photo d'un brouillon compte comme prise, et quand les premiers
 * résultats sont tous pris, on va à la page suivante ou à une requête proche.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/redis", () => ({
  redis: { keys: async () => [], set: async () => "OK" },
}));
const etat = { heroes: [] as string[], brouillons: [] as string[] };
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: async () => etat.heroes.map((u) => ({ featuredImage: u })) },
    $queryRaw: async (sql: TemplateStringsArray) =>
      sql.join("").includes("content_gen_jobs") ? etat.brouillons.map((key) => ({ key })) : [],
  },
}));
vi.mock("../../lib/config-reader", () => ({
  readProviderConfig: async () => ({ enabled: true, model: "m" }),
}));

import { selectHeroImage } from "../select-hero-image";

const raw = (id: string) => ({
  id,
  width: 3000,
  height: 2000,
  likes: 10,
  description: null,
  alt_description: "people training on artificial intelligence in a business office",
  urls: { regular: `https://images.unsplash.com/photo-${id}-hh?ixid=1` },
  links: { download_location: `https://api.unsplash.com/photos/${id}/download` },
  user: { name: "Jane", username: "j", links: { html: "https://unsplash.com/@jane" } },
});

const recherches: URL[] = [];
let repondre: (u: URL) => unknown[];

beforeEach(() => {
  etat.heroes = [];
  etat.brouillons = [];
  recherches.length = 0;
  vi.stubGlobal("fetch", async (adresse: string) => {
    if (adresse.includes("/download")) return { ok: true };
    const u = new URL(adresse);
    recherches.push(u);
    return { ok: true, json: async () => ({ total_pages: 3, results: repondre(u) }) };
  });
  process.env.UNSPLASH_ACCESS_KEY = "k";
  delete process.env.CONTENT_IMAGES_QUALITE;
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.UNSPLASH_ACCESS_KEY;
});

const ENTREE = {
  jobId: "j",
  contentType: "blog_article",
  primaryKeyword: "formation ia entreprise",
};

describe("photo de couverture sans doublon", () => {
  it("ne reprend pas la photo d'un brouillon", async () => {
    etat.brouillons = ["photo-a-hh"];
    repondre = () => [raw("a"), raw("b")];
    expect((await selectHeroImage(ENTREE))?.url).toContain("photo-b-hh");
  });

  it("tout pris en première page : prend une photo de la page suivante", async () => {
    etat.heroes = ["https://images.unsplash.com/photo-a-hh?w=1080&q=80"];
    repondre = (u) => [raw(u.searchParams.get("page") === "2" ? "c" : "a")];
    expect((await selectHeroImage(ENTREE))?.url).toContain("photo-c-hh");
  });

  it("requête précise épuisée sur toutes ses pages : essaie une requête proche", async () => {
    etat.heroes = ["https://images.unsplash.com/photo-a-hh"];
    const origine = new Set<string>();
    repondre = (u) => {
      const q = u.searchParams.get("query")!;
      if (origine.size < 1) origine.add(q);
      return [raw(origine.has(q) ? "a" : "d")];
    };
    expect((await selectHeroImage(ENTREE))?.url).toContain("photo-d-hh");
  });

  it("plus rien de libre : null, avec un nombre de recherches borné", async () => {
    etat.heroes = ["https://images.unsplash.com/photo-a-hh"];
    repondre = () => [raw("a")];
    expect(await selectHeroImage(ENTREE)).toBeNull();
    expect(recherches.length).toBeLessThanOrEqual(6);
  });

  it("les photos écartées par l'appelant (aperçu) ne sont pas reproposées", async () => {
    repondre = () => [raw("a"), raw("b")];
    const hero = await selectHeroImage({
      ...ENTREE,
      dryRun: true,
      exclure: new Set(["photo-a-hh"]),
    });
    expect(hero?.url).toContain("photo-b-hh");
  });
});
