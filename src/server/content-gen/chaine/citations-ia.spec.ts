// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AVERTISSEMENT_PANEL,
  INTERRUPTEUR_CITATIONS_IA,
  MAX_OBSERVATIONS,
  RAISON_BING_AI_INDISPONIBLE,
  SOURCE_PANEL,
  cheminCiteAxion,
  citationsIaActives,
  detailsCitationsIa,
  estCheminArticle,
  intervalleWilson,
  lireCitationsIa,
  lireObservationsPanel,
  mesureCitationsIa,
  type ObservationPanel,
} from "./citations-ia";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const ARTICLE = "/fr/blog/mon-article";
const URL_ARTICLE = `https://axion-ia.com${ARTICLE}`;

function prismaPanel(lignes: unknown[] | Error) {
  return {
    geoPanelReponse: {
      findMany:
        lignes instanceof Error
          ? vi.fn().mockRejectedValue(lignes)
          : vi.fn().mockResolvedValue(lignes),
    },
  };
}

afterEach(() => vi.unstubAllEnvs());

describe("interrupteur des citations IA", () => {
  it("éteint sauf « true » exact, relu à chaque appel", () => {
    expect(citationsIaActives({})).toBe(false);
    for (const v of ["", "1", "TRUE", "oui", " true"])
      expect(citationsIaActives({ [INTERRUPTEUR_CITATIONS_IA]: v })).toBe(false);
    expect(citationsIaActives({ [INTERRUPTEUR_CITATIONS_IA]: "true" })).toBe(true);
  });

  it("éteint : aucune lecture de la base, panel et Bing indisponibles", async () => {
    const prisma = prismaPanel([]);
    const r = await lireCitationsIa({ prisma: prisma as never });
    expect(prisma.geoPanelReponse.findMany).not.toHaveBeenCalled();
    expect(r.panel.etat).toBe("indisponible");
    expect(r.bing).toEqual({ etat: "indisponible", raison: RAISON_BING_AI_INDISPONIBLE });
  });

  it("build stub : aucune lecture, base indisponible", async () => {
    vi.stubEnv(INTERRUPTEUR_CITATIONS_IA, "true");
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@stub.invalid:5432/db");
    const prisma = prismaPanel([]);
    const r = await lireCitationsIa({ prisma: prisma as never });
    expect(prisma.geoPanelReponse.findMany).not.toHaveBeenCalled();
    expect(r.panel).toEqual({ etat: "indisponible", raison: "Base indisponible." });
  });
});

describe("reconnaissance des URL citées", () => {
  it("ne garde que axion-ia.com et ses sous-domaines, chemins normalisés", () => {
    expect(cheminCiteAxion("https://axion-ia.com/fr/blog/a")).toBe("/fr/blog/a");
    expect(cheminCiteAxion("https://www.axion-ia.com/fr/blog/a/")).toBe("/fr/blog/a");
    expect(cheminCiteAxion("https://blog.axion-ia.com/fr/blog/a?x=1#y")).toBe("/fr/blog/a");
    expect(cheminCiteAxion("http://AXION-IA.COM/fr/blog/a")).toBe("/fr/blog/a");
    for (const url of [
      "https://axion-ia.com.evil.fr/fr/blog/a",
      "https://notaxion-ia.com/fr/blog/a",
      "https://example.fr/fr/blog/a",
      "pas une url",
      "",
      42,
      null,
    ])
      expect(cheminCiteAxion(url)).toBeNull();
  });

  it("un article = un seul segment sous /fr/blog/, jamais une page d'index", () => {
    expect(estCheminArticle(ARTICLE)).toBe(true);
    for (const chemin of [
      "/fr/blog/categorie",
      "/fr/blog/categorie/ia",
      "/fr/blog/tag/ia",
      "/fr/blog/",
      "/fr/guides/a",
      "/fr/blog/A",
      "/fr/blog/a/b",
    ])
      expect(estCheminArticle(chemin)).toBe(false);
  });
});

describe("intervalle de Wilson", () => {
  it("borné dans [0, 1], refusé sans échantillon ou incohérent", () => {
    expect(intervalleWilson(0, 0)).toBeNull();
    expect(intervalleWilson(1, 0)).toBeNull();
    expect(intervalleWilson(-1, 5)).toBeNull();
    expect(intervalleWilson(6, 5)).toBeNull();
    expect(intervalleWilson(1.5, 5)).toBeNull();

    const zero = intervalleWilson(0, 10)!;
    expect(zero.bas).toBe(0);
    expect(zero.haut).toBeGreaterThan(0);
    expect(zero.haut).toBeLessThan(0.4);

    const moitie = intervalleWilson(5, 10)!;
    expect(moitie.bas).toBeGreaterThan(0.2);
    expect(moitie.haut).toBeLessThan(0.8);

    expect(intervalleWilson(10, 10)!.haut).toBeCloseTo(1, 5);
  });
});

describe("mesure d'un contenu", () => {
  const observations: ObservationPanel[] = [
    { date: d("2026-11-02"), chemins: [ARTICLE] },
    { date: d("2026-11-03"), chemins: [ARTICLE, "/fr/blog/autre"] },
    { date: d("2026-11-04"), chemins: [] },
  ];

  it("compte les réponses citantes et l'échantillon de la fenêtre", () => {
    const m = mesureCitationsIa(observations, ARTICLE, d("2026-11-01"), d("2026-11-04"))!;
    expect(m.citations).toBe(2);
    expect(m.echantillon).toBe(3);
    expect(m.intervalle?.bas).toBeGreaterThan(0);
    expect(m.periode).toEqual({ debut: d("2026-11-01"), fin: d("2026-11-04") });
  });

  it("aucune réponse dans la fenêtre : null, jamais un 0 nu", () => {
    expect(mesureCitationsIa(observations, ARTICLE, d("2026-10-01"), d("2026-10-31"))).toBeNull();
    expect(mesureCitationsIa(observations, ARTICLE, d("2026-11-05"), d("2026-11-06"))).toBeNull();
    expect(mesureCitationsIa(observations, ARTICLE, d("2026-11-05"), d("2026-11-04"))).toBeNull();
  });

  it("zéro citation sur un échantillon > 0 reste une mesure", () => {
    const m = mesureCitationsIa(
      observations,
      "/fr/blog/inconnu",
      d("2026-11-01"),
      d("2026-11-04"),
    )!;
    expect(m.citations).toBe(0);
    expect(m.echantillon).toBe(3);
  });
});

describe("lecture des réponses du panel", () => {
  it("écarte les valeurs invalides et dédoublonne un même chemin dans une réponse", async () => {
    const prisma = prismaPanel([
      {
        date: d("2026-11-02"),
        urlsCitees: [URL_ARTICLE, URL_ARTICLE, 42, "pas une url", "https://example.fr/x"],
      },
    ]);
    const obs = await lireObservationsPanel(prisma as never, d("2026-11-01"), d("2026-11-02"));
    expect(obs).toEqual([{ date: d("2026-11-02"), chemins: [ARTICLE] }]);
  });

  it("lecture en échec (table absente) : null, l'appelant dira indisponible", async () => {
    const prisma = prismaPanel(Object.assign(new Error("absente"), { code: "P2021" }));
    expect(
      await lireObservationsPanel(prisma as never, d("2026-11-01"), d("2026-11-02")),
    ).toBeNull();
  });

  it("au-delà de la borne : null plutôt qu'un total tronqué", async () => {
    const lignes = Array.from({ length: MAX_OBSERVATIONS + 1 }, () => ({
      date: d("2026-11-02"),
      urlsCitees: [],
    }));
    const prisma = prismaPanel(lignes);
    expect(
      await lireObservationsPanel(prisma as never, d("2026-11-01"), d("2026-11-02")),
    ).toBeNull();
  });
});

describe("fonction serveur : quels articles sont cités", () => {
  it("agrège par article, avec échantillon et intervalle ; pages d'index et externes écartées", async () => {
    vi.stubEnv(INTERRUPTEUR_CITATIONS_IA, "true");
    const prisma = prismaPanel([
      { date: d("2026-11-02"), urlsCitees: [URL_ARTICLE, "https://example.fr/x"] },
      {
        date: d("2026-11-03"),
        urlsCitees: [
          "https://www.axion-ia.com/fr/blog/mon-article/",
          "https://axion-ia.com/fr/blog/categorie",
        ],
      },
      { date: d("2026-11-04"), urlsCitees: [URL_ARTICLE, URL_ARTICLE] },
      { date: d("2026-11-05"), urlsCitees: ["https://axion-ia.com/fr/blog/autre"] },
    ]);
    const r = await lireCitationsIa({
      prisma: prisma as never,
      maintenant: () => d("2026-11-09"),
    });
    expect(r.panel.etat).toBe("ok");
    if (r.panel.etat !== "ok") throw new Error("panel attendu disponible");
    const p = r.panel.valeur;
    expect(p.echantillon).toBe(4);
    expect(p.periode).toEqual({ debut: d("2026-08-11"), fin: d("2026-11-09") });
    expect(p.articles.map((a) => [a.chemin, a.citations, a.echantillon])).toEqual([
      [ARTICLE, 3, 4],
      ["/fr/blog/autre", 1, 4],
    ]);
    expect(p.articles[0]!.url).toBe(URL_ARTICLE);
    expect(p.articles[0]!.intervalle?.bas).toBeGreaterThan(0);
    expect(p.articles[0]!.dernierReleve).toEqual(d("2026-11-04"));
    // Bing AI Performance reste explicitement indisponible, jamais 0.
    expect(r.bing).toEqual({ etat: "indisponible", raison: RAISON_BING_AI_INDISPONIBLE });
  });

  it("aucune réponse sur la période : indisponible, jamais un zéro", async () => {
    vi.stubEnv(INTERRUPTEUR_CITATIONS_IA, "true");
    const r = await lireCitationsIa({
      prisma: prismaPanel([]) as never,
      maintenant: () => d("2026-11-09"),
    });
    expect(r.panel).toEqual({
      etat: "indisponible",
      raison: "Aucune réponse du panel sur la période.",
    });
  });

  it("lecture impossible : indisponible, la chaîne ne s'arrête pas", async () => {
    vi.stubEnv(INTERRUPTEUR_CITATIONS_IA, "true");
    const r = await lireCitationsIa({
      prisma: prismaPanel(new Error("panne")) as never,
      maintenant: () => d("2026-11-09"),
    });
    expect(r.panel).toEqual({
      etat: "indisponible",
      raison: "Lecture des réponses du panel impossible.",
    });
  });

  it("des réponses lues sans aucun article cité : zéro mesuré, échantillon présent", async () => {
    vi.stubEnv(INTERRUPTEUR_CITATIONS_IA, "true");
    const r = await lireCitationsIa({
      prisma: prismaPanel([
        { date: d("2026-11-02"), urlsCitees: ["https://example.fr/x"] },
        { date: d("2026-11-03"), urlsCitees: [] },
      ]) as never,
      maintenant: () => d("2026-11-09"),
    });
    expect(r.panel.etat).toBe("ok");
    if (r.panel.etat !== "ok") throw new Error("panel attendu disponible");
    expect(r.panel.valeur.echantillon).toBe(2);
    expect(r.panel.valeur.articles).toEqual([]);
  });
});

describe("détail enregistré avec la mesure", () => {
  it("porte toujours la source, l'échantillon et l'intervalle", () => {
    const m = mesureCitationsIa(
      [
        { date: d("2026-11-02"), chemins: [ARTICLE] },
        { date: d("2026-11-03"), chemins: [] },
      ],
      ARTICLE,
      d("2026-11-01"),
      d("2026-11-04"),
    )!;
    const details = detailsCitationsIa(m);
    expect(details).toMatchObject({
      source: SOURCE_PANEL,
      echantillon: 2,
      periode: { debut: "2026-11-01", fin: "2026-11-04" },
      limite: AVERTISSEMENT_PANEL,
    });
    expect(details["intervalle"]).toEqual(m.intervalle);
  });

  it("sans échantillon : indisponible, jamais un chiffre nu", () => {
    expect(detailsCitationsIa(null)).toEqual({
      etat: "indisponible",
      raison: "Aucune réponse du panel sur la fenêtre de mesure.",
    });
  });
});
