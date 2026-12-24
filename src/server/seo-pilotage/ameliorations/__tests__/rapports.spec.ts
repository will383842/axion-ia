import { describe, expect, it, vi } from "vitest";

import { lireAmeliorations } from "../rapports";

const ALLUME = { SEO_AMELIORATIONS_ENABLED: "true" };

const prismaAvec = (lignes: unknown[]) => {
  const findMany = vi.fn(async () => lignes.map((r) => ({ richResultsResult: r })));
  return { prisma: { gscInspection: { findMany } } as never, findMany };
};

const rapport = async (lignes: unknown[], id: string) => {
  const r = await lireAmeliorations({ prisma: prismaAvec(lignes).prisma, env: ALLUME });
  if (r.etat !== "ok") throw new Error(r.etat);
  return r.rapports.find((x) => x.id === id);
};

describe("lireAmeliorations", () => {
  it.each([undefined, "1", "TRUE", ""])("éteint (%s) : aucune lecture", async (v) => {
    const { prisma, findMany } = prismaAvec([]);
    const env = v === undefined ? {} : { SEO_AMELIORATIONS_ENABLED: v };
    await expect(lireAmeliorations({ prisma, env })).resolves.toEqual({ etat: "eteint" });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("base illisible ou aucune page inspectée : indisponible, jamais 0", async () => {
    const casse = { gscInspection: { findMany: vi.fn().mockRejectedValue(new Error("x")) } };
    await expect(lireAmeliorations({ prisma: casse as never, env: ALLUME })).resolves.toEqual({
      etat: "indisponible",
    });
    await expect(
      lireAmeliorations({ prisma: prismaAvec([]).prisma, env: ALLUME }),
    ).resolves.toEqual({ etat: "indisponible" });
  });

  it("compte les pages, les erreurs et les avertissements par rapport", async () => {
    const lignes = [
      {
        types: ["Breadcrumbs", "Review snippets"],
        erreurs: ["Review snippets : champ manquant"],
        avertissements: [],
      },
      { types: ["Breadcrumbs"], erreurs: [], avertissements: ["Breadcrumbs : nom absent"] },
      null,
    ];
    expect(await rapport(lignes, "fil-ariane")).toMatchObject({
      pages: 2,
      pagesEnErreur: 0,
      pagesAvecAvertissement: 1,
      messages: ["Breadcrumbs : nom absent"],
    });
    expect(await rapport(lignes, "extraits-avis")).toMatchObject({ pages: 1, pagesEnErreur: 1 });
    expect(await rapport(lignes, "offres-emploi")).toMatchObject({ pages: 0 });
  });

  it("FAQ et Q&R ne se confondent pas", async () => {
    const lignes = [{ types: ["FAQ"], erreurs: [], avertissements: [] }];
    expect(await rapport(lignes, "faq")).toMatchObject({ pages: 1 });
    expect(await rapport(lignes, "questions-reponses")).toMatchObject({ pages: 0 });
  });

  it("un type inconnu reste visible et les résumés tronqués sont comptés", async () => {
    const r = await lireAmeliorations({
      prisma: prismaAvec([
        { types: ["Type neuf"], erreurs: [], avertissements: [], tronque: true },
        null,
      ]).prisma,
      env: ALLUME,
    });
    expect(r).toMatchObject({
      etat: "ok",
      pagesInspectees: 2,
      pagesAvecResultat: 1,
      pagesTronquees: 1,
      autresTypes: [{ type: "Type neuf", pages: 1 }],
    });
  });
});
