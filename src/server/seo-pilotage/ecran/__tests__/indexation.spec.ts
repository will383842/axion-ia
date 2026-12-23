import { describe, expect, it, vi } from "vitest";

import { lireIndexation, lireSitemapsEcran } from "../indexation";

const l = (chemin: string, verdict: string | null, couverture: string | null, extra = {}) => ({
  chemin,
  verdict,
  couverture,
  canoniqueGoogle: null,
  canoniqueDeclaree: null,
  inspecteLe: new Date("2026-12-03T07:00:00Z"),
  ...extra,
});

function lecteur(lignes: unknown[]) {
  return { gscInspection: { findMany: vi.fn(async () => lignes) } } as never;
}

describe("lireIndexation", () => {
  it("donne le taux par famille de l'échantillon stocké", async () => {
    const releve = (etat: string) => ({
      chemin: "/fr/blog/a",
      etat,
      inspecteLe: "2026-12-22T07:00:00.000Z",
      dernierPassage: null,
    });
    const r = await lireIndexation({
      prisma: {
        gscInspection: { findMany: async () => [] },
        contentGenConfig: {
          findUnique: async () => ({
            value: {
              semaine: "2026-12-21",
              familles: {
                blog: { tires: [], releves: [releve("exploree_non_indexee"), releve("indexee")] },
              },
              historique: [],
            },
          }),
        },
      } as never,
      redis: { hgetall: async () => ({}) },
    });
    expect(r?.familles?.lignes).toEqual([
      expect.objectContaining({ famille: "blog", precedente: null }),
    ]);
    expect(r?.familles?.lignes[0]?.courante).toMatchObject({ n: 2, taux: 0.5 });
  });
  it("regroupe par couverture et par type de page", async () => {
    const r = await lireIndexation({
      prisma: lecteur([
        l("/fr/blog/a", "NEUTRAL", "Crawled - currently not indexed"),
        l("/fr/blog/b", "NEUTRAL", "Crawled - currently not indexed"),
        l("/fr/faq/x", "NEUTRAL", "Discovered - currently not indexed"),
        l("/fr/blog/c", "PASS", "Submitted and indexed"),
      ]),
      redis: { hgetall: async () => ({}) },
    });
    expect(r?.total).toBe(4);
    expect(r?.parCouverture.find((g) => g.cle === "explore_non_indexe")?.nombre).toBe(2);
    expect(r?.parCouverture.find((g) => g.cle === "detecte_non_indexe")?.nombre).toBe(1);
    expect(r?.parCouverture.find((g) => g.cle === "indexe")?.nombre).toBe(1);
    expect(r?.parType.find((g) => g.type === "article")?.nonIndexees).toBe(2);
  });
  it("6 000 adresses ⇒ 6 000 comptées (plus aucune lecture tronquée à 5 000)", async () => {
    const lignes = Array.from({ length: 6000 }, (_, i) =>
      l(`/fr/blog/a${i}`, "NEUTRAL", "Crawled - currently not indexed"),
    );
    const findMany = vi.fn(async (_a: { take?: number }) => lignes);
    const r = await lireIndexation({
      prisma: { gscInspection: { findMany } } as never,
      redis: { hgetall: async () => ({}) },
    });
    expect(r?.total).toBe(6000);
    expect(r?.parCouverture.find((g) => g.cle === "explore_non_indexe")?.nombre).toBe(6000);
    const take = findMany.mock.calls[0]![0].take;
    expect(take === undefined || take > 50_000).toBe(true);
  });
  it("liste les canoniques divergentes et joint les résultats enrichis", async () => {
    const r = await lireIndexation({
      prisma: lecteur([
        l("/fr/blog/a", "NEUTRAL", "Duplicate", {
          canoniqueGoogle: "https://axion-ia.com/fr/blog/z",
          canoniqueDeclaree: "https://axion-ia.com/fr/blog/a",
        }),
      ]),
      redis: {
        hgetall: async () => ({
          "/fr/blog/a": JSON.stringify([
            { type: "FAQ", elements: 1, erreurs: 1, avertissements: 0 },
          ]),
        }),
      },
    });
    expect(r?.canoniquesDivergentes).toHaveLength(1);
    expect(r?.enrichis).toEqual([
      {
        chemin: "/fr/blog/a",
        resumes: [{ type: "FAQ", elements: 1, erreurs: 1, avertissements: 0 }],
      },
    ]);
  });
  it("base illisible : null (indisponible), jamais 0 ; Redis illisible : enrichis null", async () => {
    const casse = {
      gscInspection: { findMany: async () => Promise.reject(new Error("x")) },
    } as never;
    expect(
      await lireIndexation({ prisma: casse, redis: { hgetall: async () => ({}) } }),
    ).toBeNull();
    const r = await lireIndexation({
      prisma: lecteur([l("/fr/a", "PASS", "Submitted and indexed")]),
      redis: { hgetall: async () => Promise.reject(new Error("r")) },
    });
    expect(r?.enrichis).toBeNull();
  });
});

describe("lireSitemapsEcran", () => {
  it("éteint par défaut : aucun appel Google", async () => {
    const lister = vi.fn();
    const r = await lireSitemapsEcran({ env: {}, lister });
    expect(r).toEqual({ etat: "eteint" });
    expect(lister).not.toHaveBeenCalled();
  });
  it("allumé : rend la liste ; échec : indisponible", async () => {
    const env = { GSC_SITEMAPS_LECTURE_ENABLED: "true" };
    const ok = await lireSitemapsEcran({
      env,
      lister: async () => ({ etat: "ok", sitemaps: [] }),
    });
    expect(ok).toEqual({ etat: "ok", sitemaps: [] });
    const ko = await lireSitemapsEcran({ env, lister: async () => ({ etat: "erreur" }) });
    expect(ko).toEqual({ etat: "indisponible" });
  });
});

describe("classerCouverture : indexée malgré robots.txt", () => {
  it("sans verdict, « Indexed, though blocked by robots.txt » reste indexée", async () => {
    const { classerCouverture } = await import("../indexation");
    expect(classerCouverture(null, "Indexed, though blocked by robots.txt")).toBe("indexe");
  });
});
