// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  construireBacASable,
  refusContenu,
  refusEnvironnement,
} from "../../../prisma/seeds/challenges-bac-a-sable";

const BAC = {
  APPORTEUR_BAC_A_SABLE: "1",
  DATABASE_URL: "postgresql://u:p@localhost:5432/axion_test",
};

describe("jeu d'essai des challenges : la garde refuse tout ce qui ressemble à la production", () => {
  it("admet une base locale d'essai armée", () => {
    expect(refusEnvironnement(BAC)).toBeNull();
  });

  it.each([
    ["non armée", { ...BAC, APPORTEUR_BAC_A_SABLE: undefined }],
    ["mode production", { ...BAC, NODE_ENV: "production" }],
    ["hôte distant", { ...BAC, DATABASE_URL: "postgresql://u:p@db.exemple.fr:5432/axion_test" }],
    [
      "base non déclarée d'essai",
      { ...BAC, DATABASE_URL: "postgresql://u:p@localhost:5432/axion_ia" },
    ],
    ["sans adresse de base", { ...BAC, DATABASE_URL: undefined }],
  ])("refuse : %s", (_cas, env) => {
    expect(refusEnvironnement(env)).toEqual(expect.any(String));
  });

  it("ne prend pas ses propres avoirs pour des données étrangères", async () => {
    const connues: string[] = [];
    const table = {
      count: async (q: { where: { id: { notIn: string[] } } }) => {
        connues.push(...q.where.id.notIn);
        return 0;
      },
    };
    await refusContenu({
      apporteurReseau: table,
      client: table,
      factureFormation: table,
      challengeApporteur: table,
    } as never);
    for (const avoir of construireBacASable().avoirs) expect(connues).toContain(avoir.id);
  });

  it("refuse une base qui porte une seule ligne hors du jeu", async () => {
    const compte = (n: number) => ({ count: async () => n });
    const base = (factures: number) =>
      ({
        apporteurReseau: compte(0),
        client: compte(0),
        factureFormation: compte(factures),
        challengeApporteur: compte(0),
      }) as never;
    expect(await refusContenu(base(0))).toBeNull();
    expect(await refusContenu(base(1))).toContain("factures : 1");
  });
});

describe("jeu d'essai des challenges : les données", () => {
  it("se construit deux fois à l'identique, sans identifiant en double", () => {
    const jeu = construireBacASable();
    for (const lignes of Object.values(jeu)) {
      const ids = (lignes as { id?: string }[]).map((l) => l.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(construireBacASable().challenges).toEqual(jeu.challenges);
  });
});
