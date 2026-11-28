import { describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    porteCohorte: {
      findMany,
    },
  },
}));

import { lireVueCohortes } from "../porte-qualite-cohortes-io";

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
