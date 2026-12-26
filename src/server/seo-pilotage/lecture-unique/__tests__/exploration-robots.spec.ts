/** Relevé des robots (`exploration_maison`) lu pour l'écran : jamais un zéro inventé. */
import { describe, expect, it, vi } from "vitest";

import { construireVueRobots, lireVueRobots } from "../exploration-robots";

const MAINTENANT = new Date("2026-12-25T07:00:00Z");
const ligne = (date: string, robot: string, code: number, nombre: number) => ({
  date,
  robot,
  code,
  nombre,
});
const RELEVE = {
  mesureLe: "2026-12-25T06:37:00.000Z",
  jours: ["2026-12-24", "2026-12-23"],
  joursIncomplets: 1,
  cloudflareDeclare: [
    ligne("2026-12-23", "googlebot", 200, 10),
    ligne("2026-12-24", "googlebot", 200, 5),
    ligne("2026-12-24", "googlebot", 404, 2),
    ligne("2026-12-24", "gptbot", 200, 40),
  ],
  caddyVerifie: null,
  caddyEcartes: null,
};

describe("construireVueRobots", () => {
  it("cumule les jours par robot et par code, noms lisibles, plus gros d'abord", () => {
    const v = construireVueRobots(RELEVE, MAINTENANT)!;
    expect(v.codes).toEqual([200, 404]);
    expect(v.lignes).toEqual([
      { robot: "GPTBot", total: 40, parCode: { "200": 40 } },
      { robot: "Googlebot", total: 17, parCode: { "200": 15, "404": 2 } },
    ]);
    expect(v).toMatchObject({ joursIncomplets: 1, perime: false, joursDemandes: 3 });
    expect(v.jours).toEqual(["2026-12-23", "2026-12-24"]);
  });

  it("relevé trop ancien : périmé", () => {
    expect(
      construireVueRobots({ ...RELEVE, mesureLe: "2026-12-20T06:37:00.000Z" }, MAINTENANT)?.perime,
    ).toBe(true);
  });

  it("absent, forme inattendue ou sans aucune ligne : `null`, jamais un tableau vide", () => {
    for (const v of [null, undefined, [], "x", {}, { ...RELEVE, mesureLe: "hier" }]) {
      expect(construireVueRobots(v, MAINTENANT)).toBeNull();
    }
    expect(construireVueRobots({ ...RELEVE, cloudflareDeclare: [] }, MAINTENANT)).toBeNull();
  });

  it("une seule lecture ; base en panne : « illisible », distinct de « pas de relevé »", async () => {
    const findUnique = vi.fn().mockResolvedValue({ value: RELEVE });
    expect(await lireVueRobots({ contentGenConfig: { findUnique } } as never, MAINTENANT)).toEqual(
      construireVueRobots(RELEVE, MAINTENANT),
    );
    expect(findUnique).toHaveBeenCalledTimes(1);
    findUnique.mockResolvedValue(null);
    expect(
      await lireVueRobots({ contentGenConfig: { findUnique } } as never, MAINTENANT),
    ).toBeNull();
    findUnique.mockRejectedValue(new Error("panne"));
    expect(await lireVueRobots({ contentGenConfig: { findUnique } } as never, MAINTENANT)).toBe(
      "illisible",
    );
  });
});
