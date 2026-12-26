import { describe, expect, it, vi } from "vitest";

import { construireVueRobots404, lireVueRobots404 } from "../robots-404";

const MAINTENANT = new Date("2026-12-25T12:00:00Z");
const VALEUR = {
  mesureLe: "2026-12-25T06:00:00.000Z",
  jours: ["2026-12-24", "2026-12-23"],
  joursIncomplets: 1,
  robots: [
    {
      robot: "meta-externalagent",
      total: 5,
      gabarits: [{ gabarit: "/fr/blog/*", nombre: 5 }, null, { gabarit: 3 }],
    },
    null,
    { robot: "gptbot", total: 0, gabarits: [] },
  ],
};

describe("lecture des 404 par robot", () => {
  it("nom du robot, jours triés, lignes mal formées écartées", () => {
    expect(construireVueRobots404(VALEUR, MAINTENANT)).toEqual({
      mesureLe: VALEUR.mesureLe,
      perime: false,
      jours: ["2026-12-23", "2026-12-24"],
      joursIncomplets: 1,
      robots: [
        {
          robot: "meta-externalagent",
          total: 5,
          gabarits: [{ gabarit: "/fr/blog/*", nombre: 5 }],
        },
      ],
    });
  });

  it("relevé vieux de plusieurs jours : périmé", () => {
    expect(construireVueRobots404(VALEUR, new Date("2027-01-10T00:00:00Z"))!.perime).toBe(true);
  });

  it("absent, sans jour lu ou d'une autre forme : pas de relevé, jamais un zéro", () => {
    for (const v of [null, [], {}, { ...VALEUR, jours: [] }, { ...VALEUR, robots: null }])
      expect(construireVueRobots404(v, MAINTENANT)).toBeNull();
  });

  it("aucune 404 sur des jours lus : un vrai zéro", () => {
    expect(construireVueRobots404({ ...VALEUR, robots: [] }, MAINTENANT)!.robots).toEqual([]);
  });

  it("base illisible : dit « illisible »", async () => {
    const prisma = { contentGenConfig: { findUnique: vi.fn().mockRejectedValue(new Error("x")) } };
    expect(await lireVueRobots404(prisma as never, MAINTENANT)).toBe("illisible");
  });
});
