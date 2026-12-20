import { describe, expect, it } from "vitest";
import { repartir, LIMITE_OCTETS } from "../../../scripts/ci/couverture-morceaux.mjs";

const gros = (n: number, k: number) => `tests/${"x".repeat(k)}-${n}.spec.ts`;

describe("couverture-morceaux : repartir tient compte des octets", () => {
  it("un fichier nouveau évite le morceau le moins chargé en durée s'il dépasse la limite d'octets", () => {
    const g = Array.from({ length: 4 }, (_, i) => gros(i, 50)) as [string, string, string, string];
    // morceau 1 : le moins chargé en durée mais plein en octets ; morceau 2 : plus long en durée, petit en octets.
    const pleins = Array.from({ length: 1900 }, (_, i) => gros(100 + i, 50));
    const repartition = {
      morceaux: [
        { fichiers: Object.fromEntries(pleins.map((f) => [f, 0.001])) },
        { fichiers: { [g[0]]: 50 } },
        { fichiers: { [g[1]]: 60 } },
        { fichiers: { [g[2]]: 70 } },
      ],
    };
    const nouveau = "tests/nouveau-test.spec.ts";
    const r = repartir([...pleins, g[0], g[1], g[2], nouveau], repartition);
    expect(r[0]!).not.toContain(nouveau);
    expect(r[1]!).toContain(nouveau);
  });

  it("si aucun morceau ne tient, le plus court en octets, et c'est déterministe", () => {
    const connus: string[][] = Array.from({ length: 4 }, (_, m) =>
      Array.from({ length: 1900 + m * 10 }, (_, i) => gros(m * 10000 + i, 50)),
    );
    const repartition = {
      morceaux: connus.map((l, m) => ({ fichiers: Object.fromEntries(l.map((f) => [f, m + 1])) })),
    };
    const nouveau = "tests/nouveau-test.spec.ts";
    const existants = [...connus.flat(), nouveau];
    const r = repartir(existants, repartition);
    expect(connus[0]!.reduce((s, f) => s + f.length + 3, 0) + 3).toBeGreaterThan(LIMITE_OCTETS);
    expect(r[0]!).toContain(nouveau);
    expect(repartir(existants, repartition)).toEqual(r);
  });
});
