import { describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    porteCohorte: {
      findMany,
    },
  },
}));

import { accesCohortesDepuisPrisma, lireVueCohortes } from "../porte-qualite-cohortes-io";

describe("lecture des cohortes pour l'onglet 3", () => {
  it("relit les lignes telles quelles : null reste indisponible, jamais 0", async () => {
    findMany.mockResolvedValue([
      {
        id: "c1",
        semaine: new Date("2026-11-02T00:00:00Z"),
        publies: 2,
        indexes7j: null,
        indexes14j: null,
        indexes28j: null,
        impressions: null,
        noteMoyenne: null,
        derogations: 0,
        versionPorte: "v",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    const vue = await lireVueCohortes();
    if (vue.lignes.etat !== "ok") throw new Error("attendu ok");
    expect(vue.lignes.valeur[0]).toMatchObject({
      publies: 2,
      indexes7j: null,
      impressions: null,
      noteMoyenne: null,
      derogations: 0,
    });
  });

  it("table absente (P2021) : indisponible, jamais 0", async () => {
    findMany.mockImplementation(() => {
      throw Object.assign(new Error("x"), { code: "P2021" });
    });
    const vue = await lireVueCohortes();
    expect(vue.lignes).toEqual({
      etat: "indisponible",
      raison: "La table des cohortes n'existe pas encore.",
    });
  });

  it("panne de lecture : indisponible", async () => {
    findMany.mockImplementation(() => {
      throw new Error("db");
    });
    const vue = await lireVueCohortes();
    expect(vue.lignes.etat).toBe("indisponible");
  });
});

describe("accès base de la tâche des cohortes", () => {
  type Client = Parameters<typeof accesCohortesDepuisPrisma>[0];

  interface Traduction {
    readonly article: { readonly generatedByJobId: string | null };
  }
  interface LigneVerdict {
    readonly jobId: string | null;
    readonly note: number | null;
    readonly decidePar: string | null;
  }

  function fauxPrisma(
    opts: {
      traductions?: ReadonlyArray<Traduction>;
      verdicts?: ReadonlyArray<LigneVerdict>;
    } = {},
  ) {
    const trouverTraductions = vi.fn(
      async (): Promise<ReadonlyArray<Traduction>> => opts.traductions ?? [],
    );
    const trouverVerdicts = vi.fn(
      async (): Promise<ReadonlyArray<LigneVerdict>> => opts.verdicts ?? [],
    );
    const p = {
      articleTranslation: { findMany: trouverTraductions },
      contentQualityVerdict: { findMany: trouverVerdicts },
    } as unknown as Client;
    return { p, trouverTraductions, trouverVerdicts };
  }

  it("slug → generatedByJobId → verdict : un seul verdict, le plus récent, par contenu", async () => {
    const { p, trouverTraductions, trouverVerdicts } = fauxPrisma({
      traductions: [
        { article: { generatedByJobId: "job-a" } },
        { article: { generatedByJobId: null } },
        { article: { generatedByJobId: "job-b" } },
        { article: { generatedByJobId: "job-a" } },
      ],
      verdicts: [
        { jobId: "job-a", note: 91, decidePar: "will" },
        { jobId: "job-a", note: 70, decidePar: null },
        { jobId: "job-b", note: 84, decidePar: null },
        { jobId: "job-b", note: 60, decidePar: "autre" },
      ],
    });
    const acces = accesCohortesDepuisPrisma(p);

    const resultat = await acces.verdicts(["/fr/blog/a", "/fr/blog/b", "/fr/actualites/z"]);

    expect(resultat).toEqual([
      { note: 91, decidePar: "will" },
      { note: 84, decidePar: null },
    ]);
    expect(trouverTraductions).toHaveBeenCalledWith({
      where: { locale: "fr", slug: { in: ["a", "b"] } },
      select: { article: { select: { generatedByJobId: true } } },
    });
    expect(trouverVerdicts).toHaveBeenCalledWith({
      where: { jobId: { in: ["job-a", "job-b"] }, mode: "reel" },
      orderBy: { createdAt: "desc" },
      select: { jobId: true, note: true, decidePar: true },
    });
  });

  it("L5 : les routes noindex sont exclues du dénominateur, l'indexabilité inconnue reste comptée", async () => {
    const trouverRoutes = vi.fn(async () => []);
    const p = { siteRoute: { findMany: trouverRoutes } } as unknown as Client;
    await accesCohortesDepuisPrisma(p).routes({
      debut: new Date("2026-11-02"),
      finExclue: new Date("2026-11-09"),
    });
    const where = (trouverRoutes.mock.calls[0] as unknown as [{ where: { NOT: unknown } }])[0]
      .where;
    expect(where.NOT).toContainEqual({ isIndexable: false });
    expect(where.NOT).toContainEqual({ pathRendered: { contains: "[" } });
  });

  it("aucun chemin /fr/blog : aucun verdict et aucune requête", async () => {
    const { p, trouverTraductions, trouverVerdicts } = fauxPrisma();
    const acces = accesCohortesDepuisPrisma(p);

    await expect(acces.verdicts(["/fr/actualites/z"])).resolves.toEqual([]);
    expect(trouverTraductions).not.toHaveBeenCalled();
    expect(trouverVerdicts).not.toHaveBeenCalled();
  });

  it("slug sans article généré par un job : aucun verdict et aucune requête de verdict", async () => {
    const { p, trouverVerdicts } = fauxPrisma({
      traductions: [{ article: { generatedByJobId: null } }],
    });
    const acces = accesCohortesDepuisPrisma(p);

    await expect(acces.verdicts(["/fr/blog/a"])).resolves.toEqual([]);
    expect(trouverVerdicts).not.toHaveBeenCalled();
  });
});
