// @vitest-environment node

/**
 * O8-1 — relevé des articles « explorés, non indexés » et propositions (enrichir, fusionner, laisser).
 * Toutes les données sont fictives.
 */
import { describe, expect, it, vi } from "vitest";

import { chargerExplorees, exploreesActif, type ReleveExplorees } from "../releve";

const MAINTENANT = new Date("2030-06-30T12:00:00.000Z");
const jours = (n: number) => new Date(MAINTENANT.getTime() - n * 86_400_000);
const ALLUME = { SEO_EXPLOREES_ENABLED: "true" };
const COMMUNES = new Map([["ville-fictive", { nom: "Ville Fictive", region: "Région" }]]);

const EXPLOREE = "Crawled - currently not indexed";
const INDEXEE = "Submitted and indexed";

/** Texte fictif : `n` mots propres à `graine`, aucune suite partagée entre deux graines. */
const texte = (graine: string, n = 60) =>
  Array.from({ length: n }, (_, i) => `${graine}${i}`).join(" ");

interface Faux {
  slug: string;
  titre?: string;
  theme?: string | null;
  corps?: string;
  publie?: number;
  isNews?: boolean;
  palier?: string;
  renomme?: boolean;
  quality?: number | null;
  seo?: number | null;
  /** États Google : [il y a N jours, couverture]. */
  etats?: Array<[number, string]>;
  clics?: number;
  modif?: { etat: string; appliquee?: number };
}

const concerne = (slug: string, plus: Partial<Faux> = {}): Faux => ({
  slug,
  etats: [[60, EXPLOREE]],
  ...plus,
});
const indexe = (slug: string, plus: Partial<Faux> = {}): Faux => ({
  slug,
  etats: [[60, INDEXEE]],
  ...plus,
});

function fausseBase(articles: Faux[]) {
  const appels: string[] = [];
  const note = (nom: string) => appels.push(nom);
  const id = (f: Faux) => `id-${f.slug}`;
  const chemin = (f: Faux) => `/fr/blog/${f.slug}`;
  const prisma = {
    articleTranslation: {
      findMany: vi.fn(async (a: { where?: { articleId?: { in: string[] } } }) => {
        note("articleTranslation");
        const ids = a.where?.articleId?.in;
        if (ids) {
          return articles
            .filter((f) => ids.includes(id(f)))
            .map((f) => ({ articleId: id(f), body: f.corps ?? texte(f.slug) }));
        }
        return articles.map((f) => {
          const theme = f.theme === undefined ? "theme-a" : f.theme;
          return {
            articleId: id(f),
            slug: f.slug,
            title: f.titre ?? f.slug,
            article: {
              categoryId: theme,
              category: theme ? { nameFr: `Nom ${theme}` } : null,
              publishedAt: jours(f.publie ?? 100),
              indexationTier: f.palier ?? "tier_1_indexable",
              isNews: f.isNews ?? false,
              templateVariant: null,
              qualityScore: f.quality === undefined ? 80 : f.quality,
              seoScore: f.seo ?? null,
              plagiarismScore: null,
              _count: { slugHistory: f.renomme ? 1 : 0 },
            },
          };
        });
      }),
    },
    gscInspection: {
      findFirst: vi.fn(async () => {
        note("gscInspection");
        return { inspecteLe: jours(90) };
      }),
      findMany: vi.fn(async () => {
        note("gscInspection");
        return articles.flatMap((f) =>
          (f.etats ?? []).map(([n, couverture]) => ({
            chemin: chemin(f),
            inspecteLe: jours(n),
            verdict: couverture === INDEXEE ? "PASS" : "NEUTRAL",
            couverture,
          })),
        );
      }),
    },
    seoModification: {
      findMany: vi.fn(async () => {
        note("seoModification");
        return articles.flatMap((f) =>
          f.modif
            ? [
                {
                  cibleId: id(f),
                  etat: f.modif.etat,
                  appliqueeLe: f.modif.appliquee === undefined ? null : jours(f.modif.appliquee),
                },
              ]
            : [],
        );
      }),
    },
    gscPageJour: {
      groupBy: vi.fn(async () => {
        note("gscPageJour");
        return articles
          .filter((f) => f.clics)
          .map((f) => ({
            chemin: chemin(f),
            _sum: { clics: f.clics, impressions: 10, positionSum: 0 },
          }));
      }),
    },
  };
  return { prisma: prisma as never, appels };
}

async function releve(articles: Faux[]): Promise<ReleveExplorees> {
  const r = await chargerExplorees(fausseBase(articles).prisma, ALLUME, COMMUNES, MAINTENANT);
  if (!r) throw new Error("relevé attendu");
  return r;
}
const slugs = (r: ReleveExplorees) => r.articles.map((a) => a.chemin.split("/").pop()).sort();
const un = (r: ReleveExplorees, slug: string) =>
  r.articles.find((a) => a.chemin === `/fr/blog/${slug}`)!;

describe("interrupteur et panne", () => {
  it("n'est allumé que par « true » exact", () => {
    expect(exploreesActif({})).toBe(false);
    expect(exploreesActif({ SEO_EXPLOREES_ENABLED: "1" })).toBe(false);
    expect(exploreesActif(ALLUME)).toBe(true);
  });

  it("éteint : undefined, aucune lecture", async () => {
    const { prisma, appels } = fausseBase([concerne("alpha")]);
    expect(await chargerExplorees(prisma, {}, COMMUNES, MAINTENANT)).toBeUndefined();
    expect(appels).toEqual([]);
  });

  it("panne : null, jamais une liste vide", async () => {
    const prisma = {
      articleTranslation: {
        findMany: async () => {
          throw new Error("panne");
        },
      },
    } as never;
    expect(await chargerExplorees(prisma, ALLUME, COMMUNES, MAINTENANT)).toBeNull();
  });
});

describe("articles concernés", () => {
  it("non indexé depuis 28 jours sans interruption", async () => {
    const r = await releve([
      concerne("depuis-27", { etats: [[27, EXPLOREE]] }),
      concerne("depuis-28", { etats: [[28, EXPLOREE]] }),
      concerne("revenu", {
        etats: [
          [80, EXPLOREE],
          [40, INDEXEE],
          [10, EXPLOREE],
        ],
      }),
      concerne("indexe-depuis", {
        etats: [
          [80, EXPLOREE],
          [5, INDEXEE],
        ],
      }),
      concerne("deux-lignes", {
        etats: [
          [50, EXPLOREE],
          [3, EXPLOREE],
        ],
      }),
      concerne("jamais-vu", { etats: [] }),
    ]);
    expect(slugs(r)).toEqual(["depuis-28", "deux-lignes"]);
    expect(un(r, "deux-lignes").depuis).toBe(jours(50).toISOString().slice(0, 10));
    expect(r.inspectionsDepuis).toBe(jours(90).toISOString().slice(0, 10));
  });

  it("exclut actualité, guide, ville, hors plan, trop récent, modification SEO", async () => {
    const r = await releve([
      concerne("garde"),
      concerne("actu", { isNews: true }),
      concerne("guide-outil"),
      concerne("outil-ville-fictive"),
      concerne("hors-plan", { palier: "tier_2_noindex_follow" }),
      concerne("recent", { publie: 27 }),
      concerne("propose", { modif: { etat: "proposee" } }),
      concerne("modifie", { modif: { etat: "appliquee", appliquee: 27 } }),
      concerne("modifie-avant", { modif: { etat: "appliquee", appliquee: 28 } }),
      concerne("sans-theme", { theme: null }),
    ]);
    expect(slugs(r)).toEqual(["garde", "modifie-avant"]);
    expect(r.sansTheme).toBe(1);
  });
});

describe("propositions", () => {
  it("un clic sur 90 jours : laisser, même avec un doublon", async () => {
    const corps = texte("commun");
    const r = await releve([concerne("cliquee", { clics: 1, corps }), indexe("pivot", { corps })]);
    expect(un(r, "cliquee").action).toBe("laisser");
    expect(un(r, "cliquee").cible).toBeUndefined();
  });

  it("30 % de texte commun avec un article indexé : fusionner vers le plus proche", async () => {
    const corps = texte("commun", 100);
    const r = await releve([
      concerne("double", { corps }),
      indexe("partiel", { corps: `${texte("commun", 50)} ${texte("x", 50)}` }),
      indexe("copie", { corps: `<p>${corps}</p>` }),
    ]);
    expect(un(r, "double").action).toBe("fusionner");
    expect(un(r, "double").cible?.chemin).toBe("/fr/blog/copie");
  });

  it("même sujet qu'un article indexé d'un autre thème : fusionner", async () => {
    const r = await releve([
      concerne("sujet-un", { titre: "Réussir la facturation électronique fictive" }),
      indexe("sujet-deux", {
        titre: "Réussir la facturation électronique fictive",
        theme: "theme-b",
      }),
    ]);
    expect(un(r, "sujet-un").action).toBe("fusionner");
    expect(un(r, "sujet-un").cible?.chemin).toBe("/fr/blog/sujet-deux");
  });

  it.each([
    [
      "mêmes mots dans un autre ordre",
      "Préparer budget trésorerie annuelle fictive",
      "Trésorerie annuelle fictive : préparer budget",
    ],
    ["une faute de frappe", "Organiser les congés d'été", "Organiser les congé d'été"],
  ])("même sujet (%s) : fusionner", async (_cas, titre, autre) => {
    const r = await releve([concerne("s1", { titre }), indexe("s2", { titre: autre })]);
    expect(un(r, "s1").action).toBe("fusionner");
  });

  it("doublon d'un article non indexé ou « ville » : enrichir", async () => {
    const corps = texte("commun");
    const autre = texte("autre");
    const r = await releve([
      concerne("jumeau-a", { corps }),
      concerne("jumeau-b", { corps }),
      concerne("seul", { corps: autre }),
      indexe("outil-ville-fictive", { corps: autre }),
    ]);
    expect(r.articles.map((a) => a.action)).toEqual(["enrichir", "enrichir", "enrichir"]);
  });

  it("enrichir : mots contre la médiane des indexés du thème, notes, empreinte", async () => {
    const r = await releve([
      concerne("court", { corps: texte("court", 10), quality: 72, seo: 65 }),
      indexe("i1", { corps: texte("u", 100) }),
      indexe("i2", { corps: texte("v", 200) }),
      indexe("i3", { corps: texte("w", 900) }),
    ]);
    const a = un(r, "court");
    expect(a.raisons.join(" · ")).toContain("10 mots, médiane des articles indexés du thème : 200");
    expect(a.raisons.join(" · ")).toContain("qualité 72");
    expect(a.raisons.join(" · ")).toContain("SEO 65");
    expect(a.hashCorps).toMatch(/^[0-9a-f]{64}$/);
  });

  it("un article déjà renommé n'est jamais fusionné", async () => {
    const corps = texte("commun");
    const r = await releve([concerne("renomme", { renomme: true, corps }), indexe("p", { corps })]);
    expect(un(r, "renomme").action).toBe("enrichir");
  });
});

describe("thèmes", () => {
  it("le plus d'« enrichir » d'abord ; égalités toujours résolues pareil", async () => {
    const corps = texte("commun");
    const articles = [
      concerne("b1", { theme: "theme-b" }),
      concerne("b2", { theme: "theme-b" }),
      concerne("a1", { theme: "theme-a" }),
      concerne("c1", { theme: "theme-c" }),
      concerne("c2", { theme: "theme-c", corps }),
      concerne("d1", { theme: "theme-d" }),
      indexe("pivot", { corps, theme: "theme-z" }),
    ];
    const r = await releve(articles);
    expect(r.themes.map((t) => t.id)).toEqual(["theme-b", "theme-c", "theme-a", "theme-d"]);
    expect(r.themes[1]).toEqual({
      id: "theme-c",
      nom: "Nom theme-c",
      concernes: 2,
      enrichir: 1,
      fusionner: 1,
      laisser: 0,
    });
    const inverse = await releve([...articles].reverse());
    expect(inverse.themes).toEqual(r.themes);
  });
});
