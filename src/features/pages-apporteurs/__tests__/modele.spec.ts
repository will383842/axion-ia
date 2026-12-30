import { describe, expect, it } from "vitest";

import { REGISTRE } from "../registre";
import { pageSchema } from "../types";
import { temoin } from "./essais";

describe("registre et schéma", () => {
  it("107 pages (27, 41, 16, 20, puis les ajouts), sujets, numéros et étiquettes uniques", () => {
    expect(REGISTRE).toHaveLength(107);
    for (const cle of ["slug", "numero", "depuis"] as const) {
      expect(new Set(REGISTRE.map((e) => e[cle])).size).toBe(107);
    }
  });

  it("7 pages [D] en vague 1 : 5, 7, 11, 13, 15, 20, 61", () => {
    const d = REGISTRE.slice(0, 27)
      .filter((e) => e.droit)
      .map((e) => Number(e.numero));
    expect(d.sort((a, b) => a - b)).toEqual([5, 7, 11, 13, 15, 20, 61]);
  });

  it("le schéma refuse un champ inconnu, une date fausse et un exemple sans taille", () => {
    expect(pageSchema.safeParse({ ...temoin(), inconnu: 1 }).success).toBe(false);
    expect(pageSchema.safeParse({ ...temoin(), publieLe: "26/12/2026" }).success).toBe(false);
    expect(pageSchema.safeParse({ ...temoin(), publieLe: "2026-13-40" }).success).toBe(false);
    const p = temoin() as unknown as { sections: Array<{ bloc: Record<string, unknown> }> };
    p.sections[0]!.bloc = { type: "exemples", exemples: [{ titre: "a", texte: "b" }] };
    expect(pageSchema.safeParse(p).success).toBe(false);
  });

  it("une illustration sans taille est refusée", () => {
    const p = temoin() as unknown as { illustration: Record<string, unknown> };
    delete p.illustration["taille"];
    expect(pageSchema.safeParse(p).success).toBe(false);
  });

  it("une situation sans origine est refusée", () => {
    const p = temoin() as unknown as { sections: Array<{ bloc: unknown }> };
    p.sections[0]!.bloc = {
      type: "situations",
      scenes: [
        { titre: "a", texte: "b" },
        { titre: "c", texte: "d" },
      ],
    };
    expect(pageSchema.safeParse(p).success).toBe(false);
  });
});
