import { describe, expect, it, vi } from "vitest";

import { JOURS_MESURE, lireDecisions } from "../decisions";

const MS = 24 * 3600 * 1000;
const t0 = new Date("2026-12-01T10:00:00Z");

const A1 = "11111111-1111-4111-8111-111111111111";
const A2 = "22222222-2222-4222-8222-222222222222";
const A3 = "33333333-3333-4333-8333-333333333333";
const aucunArticle = { articleTranslation: { findMany: vi.fn(async () => [] as unknown[]) } };

function lecteur(proposees: unknown[], appliquees: unknown[]) {
  const findMany = vi.fn(async (a: { where: { etat: unknown } }) =>
    JSON.stringify(a.where.etat).includes("proposee") ? proposees : appliquees,
  );
  return { ...aucunArticle, seoModification: { findMany } };
}

describe("lireDecisions", () => {
  it("proposition : page, champ, ancien texte, texte proposé, raison", async () => {
    const r = await lireDecisions(
      lecteur(
        [
          {
            id: "p1",
            cibleType: "article",
            cibleId: "a1",
            url: "/fr/blog/x",
            champ: "metaTitle",
            avant: { valeur: "Ancien" },
            apres: { valeur: "Nouveau" },
            raison: "Peu de clics",
            proposeeLe: t0,
          },
        ],
        [],
      ),
    );
    expect(r?.propositions).toEqual([
      {
        id: "p1",
        page: "/fr/blog/x",
        champ: "metaTitle",
        ancien: "Ancien",
        propose: "Nouveau",
        raison: "Peu de clics",
        proposeeLe: "2026-12-01",
      },
    ]);
  });

  it("en mesure : date d'application et échéance à J+28", async () => {
    const r = await lireDecisions(
      lecteur(
        [],
        [
          {
            id: "m1",
            cibleType: "ville",
            cibleId: "a1",
            url: null,
            champ: "metaDescription",
            etat: "appliquee",
            appliqueeLe: t0,
          },
        ],
      ),
    );
    expect(JOURS_MESURE).toBe(28);
    expect(r?.enMesure[0]).toMatchObject({
      id: "m1",
      page: "a1",
      appliqueeLe: "2026-12-01",
      echeance: new Date(t0.getTime() + 28 * MS).toISOString().slice(0, 10),
    });
  });

  it("texte absent ou non textuel : chaîne vide, jamais d'erreur", async () => {
    const r = await lireDecisions(
      lecteur(
        [
          {
            id: "p1",
            cibleType: "article",
            cibleId: "a1",
            url: null,
            champ: "metaTitle",
            avant: null,
            apres: { valeur: 3 },
            raison: null,
            proposeeLe: t0,
          },
        ],
        [],
      ),
    );
    expect(r?.propositions[0]).toMatchObject({ ancien: "", propose: "", raison: null });
  });

  it("table illisible : null (« indisponible »), jamais une liste vide", async () => {
    const l = {
      ...aucunArticle,
      seoModification: { findMany: vi.fn().mockRejectedValue(new Error("x")) },
    };
    expect(await lireDecisions(l)).toBeNull();
  });
});

describe("lireDecisions : journal K10-auto", () => {
  it("un retrait du plan n'est pas « en mesure » (ni mesuré, ni annulable ici)", async () => {
    const l = lecteur([], []);
    await lireDecisions(l);
    const appliquees = l.seoModification.findMany.mock.calls[1]![0] as {
      where: Record<string, unknown>;
    };
    expect(appliquees.where["cibleType"]).toEqual({
      notIn: ["plan_du_site", "redirection_301"],
    });
  });
});

describe("« Changements publiés » : le titre et l'adresse, jamais un identifiant", () => {
  const ligne = (id: string, cibleId: string, extra: object = {}) => ({
    id,
    cibleType: "article",
    cibleId,
    url: null,
    champ: "body",
    etat: "appliquee",
    appliqueeLe: t0,
    ...extra,
  });
  const article = (
    articleId: string,
    slug: string,
    title: string,
    isNews = false,
    status = "published",
  ) => ({
    articleId,
    slug,
    title,
    article: { isNews, templateVariant: null, status },
  });
  const lire = async (lignes: unknown[], findMany: (a: unknown) => Promise<unknown[]>) => {
    const r = await lireDecisions({
      ...lecteur([], lignes),
      articleTranslation: { findMany },
    });
    return r?.enMesure.map((l) => [l.titre, l.page]);
  };

  it("titre et adresse actuelle, en UNE lecture pour toute la liste", async () => {
    const findMany = vi.fn(async () => [
      article(A1, "ia-pme", "L'IA en PME"),
      article(A2, "loi-ia", "La loi IA", true),
    ]);
    expect(
      await lire(
        [ligne("m1", A1), ligne("m2", A2), ligne("m3", A1, { url: "/fr/blog/vieux" })],
        findMany,
      ),
    ).toEqual([
      ["L'IA en PME", "/fr/blog/ia-pme"],
      ["La loi IA", "/fr/actualites/loi-ia"],
      ["L'IA en PME", "/fr/blog/ia-pme"],
    ]);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("article retiré du site : dit, son adresse ne passe pas pour une page en ligne", async () => {
    const r = await lire([ligne("m1", A1), ligne("m2", A2)], async () => [
      article(A1, "ia-pme", "L'IA en PME", false, "archived"),
      article(A2, "loi-ia", "La loi IA", true),
    ]);
    expect(r).toEqual([
      ["L'IA en PME (hors ligne)", "/fr/blog/ia-pme"],
      ["La loi IA", "/fr/actualites/loi-ia"],
    ]);
  });

  it("article introuvable : dit, sans identifiant ; l'adresse d'alors reste montrée si on l'a", async () => {
    const r = await lire(
      [ligne("m1", A3), ligne("m2", A3, { url: "/fr/blog/parti" }), ligne("m3", "pas-un-uuid")],
      async () => [],
    );
    expect(r?.map((l) => l[0])).toEqual(Array(3).fill("Article introuvable"));
    expect(r?.[1]?.[1]).toBe("/fr/blog/parti");
    expect(JSON.stringify(r)).not.toMatch(/33333333|pas-un-uuid/);
  });

  it("identifiant mal formé : pas envoyé à la base, qui refuserait toute la lecture", async () => {
    const findMany = vi.fn(async (_: unknown) => [article(A1, "ia-pme", "L'IA en PME")]);
    await lire([ligne("m1", A1), ligne("m2", "pas-un-uuid")], findMany);
    expect(JSON.stringify(findMany.mock.calls[0]![0])).not.toContain("pas-un-uuid");
  });

  it("articles illisibles : la liste reste, sans prétendre que l'article n'existe plus", async () => {
    const r = await lire([ligne("m1", A1)], () => Promise.reject(new Error("panne")));
    expect(r).toHaveLength(1);
    expect(JSON.stringify(r)).not.toMatch(/introuvable|11111111/);
    expect(r?.[0]?.[0]).toContain("indisponible");
  });

  it("sans article dans la liste : aucune lecture d'article", async () => {
    const findMany = vi.fn(async () => []);
    const r = await lire([{ ...ligne("m1", "12:blog"), cibleType: "pr" }], findMany);
    expect(r).toEqual([[null, "PR #12"]]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
