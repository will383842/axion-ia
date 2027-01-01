// Ancien espace : « Premiers pas » suspendu ou fini reste dit. Personnes et dates INVENTÉES.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ suspenduLe: null as Date | null }));
vi.mock("../challenge-donnees", () => ({
  lireReglementChallenge: async () => ({ titre: "Premiers pas" }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findMany: async (a: { where: { suspenduLe?: null } }) =>
        a.where.suspenduLe === null && h.suspenduLe
          ? []
          : [
              {
                id: "c-pp",
                titre: "Premiers pas",
                statut: "publie",
                archiveAt: null,
                suspenduLe: h.suspenduLe,
                debutLe: new Date("2031-01-01T00:00:00Z"),
                finLe: new Date("2031-12-31T00:00:00Z"),
                paiementJusquAu: new Date("2032-02-14T00:00:00Z"),
                dureeIndividuelleJours: 100,
                departAuPlusTotLe: new Date("2031-01-01T00:00:00Z"),
              },
            ],
    },
    apporteurReseau: {
      findUnique: async () => ({ signeParSocieteAt: new Date("2031-03-12T10:00:00Z") }),
    },
    challengePrime: { findMany: async () => [] },
  },
}));

import { lireMesPremiersPas } from "../premiers-pas-espace";

beforeEach(() => {
  process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"] = "true";
  h.suspenduLe = null;
});

describe("Premiers pas, ancien espace", () => {
  it("en cours : les deux dates, sans autre mention", async () => {
    expect(await lireMesPremiersPas("a", "2031-04-01")).toEqual([
      { id: "c-pp", titre: "Premiers pas", debutLe: "2031-03-12", finLe: "2031-06-20" },
    ]);
  });

  it("suspendu : montré, avec le jour", async () => {
    h.suspenduLe = new Date("2031-04-01T10:00:00Z");
    const [c] = await lireMesPremiersPas("a", "2031-04-02");
    expect(c?.suspenduLe).toBe("2031-04-01");
  });

  it("fini depuis peu : montré et dit fini ; longtemps après : plus rien", async () => {
    const [c] = await lireMesPremiersPas("a", "2031-07-01");
    expect(c?.fini).toBe(true);
    expect(await lireMesPremiersPas("a", "2031-12-01")).toEqual([]);
  });
});
