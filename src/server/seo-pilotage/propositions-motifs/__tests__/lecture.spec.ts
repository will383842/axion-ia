import { describe, it, expect } from "vitest";
import { lireCorrections } from "../lecture";

const det = (o: Record<string, unknown>) => ({
  action: "laisser_404",
  motif: "introuvable_404",
  famille: "blog",
  chemin: "/fr/x",
  preuves: ["p"],
  sources: [],
  decision: true,
  ...o,
});

describe("lireCorrections", () => {
  it("rend les lignes ouvertes de la dernière semaine et les adresses à revalider", async () => {
    const prisma = {
      seoOpportunite: {
        findFirst: async () => ({ semaine: new Date("2026-12-14") }),
        findMany: async (a: { where: { etat: string } }) =>
          a.where.etat === "ouverte"
            ? [
                { id: "1", priorite: 5, details: det({}) },
                { id: "2", priorite: 1, details: { action: "inconnue" } },
              ]
            : [{ details: det({ chemin: "/fr/revenue" }) }],
      },
      seoUrlConnue: { findMany: async () => [{ chemin: "/fr/revenue" }] },
    } as never;
    const r = await lireCorrections(prisma);
    expect(r?.ouvertes.map((c) => c.id)).toEqual(["1"]);
    expect(r?.aRevalider).toEqual(["/fr/revenue"]);
  });
  it("illisible ⇒ null, jamais « aucune »", async () => {
    const prisma = {
      seoOpportunite: {
        findFirst: async () => {
          throw { code: "P2021" };
        },
      },
    } as never;
    expect(await lireCorrections(prisma)).toBeNull();
  });
});
