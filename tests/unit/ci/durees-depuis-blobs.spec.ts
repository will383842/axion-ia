// @vitest-environment node
import { describe, expect, it } from "vitest";

import { combiner, lireBlob } from "../../../scripts/ci/durees-depuis-blobs.mjs";

describe("durées relevées dans les rapports blob (scripts/ci/durees-depuis-blobs.mjs)", () => {
  it("lireBlob additionne exécution, collecte et préparation, et rend un chemin relatif", () => {
    const blob = JSON.stringify([
      ["1", "2"],
      "2.1.9",
      ["3"],
      { filepath: "4", collectDuration: 500, setupDuration: 100, result: "5" },
      "/home/runner/work/axion-ia/axion-ia/src/a.spec.ts",
      { duration: 1400 },
    ]);
    expect(lireBlob(blob)).toEqual([{ name: "src/a.spec.ts", secondes: 2 }]);
  });

  it("combiner ramène les machines à la même vitesse puis prend la médiane", () => {
    const blob = (lenteur: number) => [
      { name: "a", secondes: 2 * lenteur },
      { name: "b", secondes: 4 * lenteur },
    ];
    expect(combiner([blob(1), blob(2), blob(1)])).toEqual([
      { name: "a", secondes: 2 },
      { name: "b", secondes: 4 },
    ]);
  });
});
