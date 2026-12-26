// P-dc-5 : relevé en lecture seule des articles « mot-clé + ville ».
import { describe, expect, it, vi } from "vitest";
import { chargerArticlesVille, releverArticlesVille, villeDuSlug } from "../releve";

const VILLES = new Map([
  ["lyon", { nom: "Lyon", region: "auvergne-rhone-alpes" }],
  ["saint-priest", { nom: "Saint-Priest", region: "auvergne-rhone-alpes" }],
  ["priest", { nom: "Priest", region: "occitanie" }],
  ["lille", { nom: "Lille", region: "hauts-de-france" }],
]);
const commun = Array.from({ length: 30 }, (_, i) => `commun${i}`).join(" ");
const propre = (p: string) => Array.from({ length: 30 }, (_, i) => `${p}${i}`).join(" ");

describe("villeDuSlug", () => {
  it("la ville est à la fin de l'adresse, la plus longue l'emporte", () => {
    expect(villeDuSlug("formation-ia-saint-priest", VILLES)).toBe("saint-priest");
    expect(villeDuSlug("formation-ia-lyon", VILLES)).toBe("lyon");
    expect(villeDuSlug("lyon-et-l-ia", VILLES)).toBeNull();
    expect(villeDuSlug("formation-ia-grandlyon", VILLES)).toBeNull();
  });
});

describe("villeDuSlug : adresses de la chaîne, mots vides retirés", () => {
  const communes = new Map(
    ["aix-en-provence", "le-mans", "pont-l-eveque", "pont-eveque"].map((s) => [
      s,
      { nom: s, region: "r" },
    ]),
  );
  it("retrouve la commune dont l'adresse a perdu « en », « le »…", () => {
    expect(villeDuSlug("formation-ia-aix-provence", communes)).toBe("aix-en-provence");
    expect(villeDuSlug("formation-ia-mans", communes)).toBe("le-mans");
    expect(villeDuSlug("formation-ia-aix-en-provence", communes)).toBe("aix-en-provence");
  });
  it("une commune réelle l'emporte sur la forme courte d'une autre", () => {
    expect(villeDuSlug("formation-ia-pont-eveque", communes)).toBe("pont-eveque");
  });
});

describe("releverArticlesVille", () => {
  const r = releverArticlesVille(
    [
      {
        slug: "a-lyon",
        corps: `<p>${commun}</p>`,
        statut: "published",
        palier: "tier_1_indexable",
      },
      { slug: "b-lille", corps: commun, statut: "published", palier: "tier_2_noindex_follow" },
      { slug: "c-lyon", corps: propre("z"), statut: "draft", palier: "tier_1_indexable" },
      { slug: "sans-rapport", corps: commun, statut: "published", palier: "tier_1_indexable" },
    ],
    VILLES,
  );
  it("compte par état, sans les articles sans ville", () => {
    expect(r.total).toBe(3);
    expect(r.parEtat).toEqual({
      publie_indexable: 1,
      publie_noindex: 1,
      brouillon: 1,
      archive: 0,
    });
    expect(r.parRegion).toEqual([
      { region: "auvergne-rhone-alpes", articles: 2 },
      { region: "hauts-de-france", articles: 1 },
    ]);
  });
  it("similitude : part des suites de 6 mots retrouvées dans l'article le plus proche", () => {
    const par = new Map(r.articles.map((a) => [a.slug, a]));
    expect(par.get("a-lyon")).toMatchObject({ partCommune: 1, proche: "b-lille" });
    expect(par.get("c-lyon")?.partCommune).toBe(0);
    expect(r.similitude).toEqual({ forte: 2, moyenne: 0, faible: 1, nonMesuree: 0 });
  });
  it("texte trop court : non mesuré, jamais 0 %", () => {
    const c = releverArticlesVille(
      [
        {
          slug: "a-lyon",
          corps: "trois mots ici",
          statut: "published",
          palier: "tier_1_indexable",
        },
      ],
      VILLES,
    );
    expect(c.articles[0]?.partCommune).toBeNull();
    expect(c.similitude.nonMesuree).toBe(1);
  });
});

describe("chargerArticlesVille", () => {
  const prisma = () => ({
    articleTranslation: {
      findMany: vi.fn(async () => []),
    },
  });
  it("éteint par défaut : aucune lecture", async () => {
    const p = prisma();
    expect(await chargerArticlesVille(p as never, {}, VILLES)).toBeUndefined();
    expect(p.articleTranslation.findMany).not.toHaveBeenCalled();
  });
  it("base illisible : null, pas un zéro", async () => {
    const p = {
      articleTranslation: { findMany: vi.fn(async () => Promise.reject(new Error("x"))) },
    };
    expect(
      await chargerArticlesVille(p as never, { SEO_ARTICLES_VILLE_ENABLED: "true" }, VILLES),
    ).toBeNull();
  });
});

describe("régions du relevé", () => {
  it("le vrai nom de la région, pour toutes les communes du site", async () => {
    const { communesDuSite } = await import("../../explorees/communes");
    const communes = await communesDuSite();
    expect(communes.get("lyon")?.region).toBe("Auvergne-Rhône-Alpes");
    const regions = [...new Set([...communes.values()].map((c) => c.region))];
    expect(regions).toContain("Île-de-France");
    // Un nom brut est en minuscules et sans espace : aucun ne doit passer.
    expect(regions.filter((r) => /^[a-z-]+$/.test(r))).toEqual([]);
  });
});
