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

describe("lireCorrections : adresses retirées du plan (K10-auto)", () => {
  const retiree = {
    id: "9",
    cible: "retirer_du_plan:/fr/vieux",
    priorite: 4,
    details: det({ action: "retirer_du_plan", chemin: "/fr/vieux" }),
  };
  const prisma = () =>
    ({
      contentGenConfig: {
        findUnique: async () => ({
          value: {
            retraits: [{ chemin: "/fr/vieux", cible: retiree.cible, le: "2026-12-01T00:00:00Z" }],
          },
        }),
      },
      seoOpportunite: {
        findFirst: async () => ({ semaine: new Date("2026-12-14") }),
        findMany: async (a: { where: { etat: string; semaine?: Date; cible?: unknown } }) =>
          a.where.etat === "ouverte" && a.where.cible ? [retiree, { ...retiree, id: "8" }] : [],
      },
      seoUrlConnue: { findMany: async () => [] },
    }) as never;

  it("reste à l'écran après sa semaine : « Écarter » la remet au plan", async () => {
    const r = await lireCorrections(prisma(), { SEO_CORRECTIONS_AUTO_ENABLED: "true" });
    expect(r?.ouvertes.map((c) => c.id)).toEqual(["9"]);
    expect(r?.ouvertes[0]?.preuves.join(" ")).toContain("Retirée du plan le 2026-12-01");
  });

  it("interrupteur éteint : écran inchangé", async () => {
    const r = await lireCorrections(prisma(), {});
    expect(r?.ouvertes).toEqual([]);
  });
});
