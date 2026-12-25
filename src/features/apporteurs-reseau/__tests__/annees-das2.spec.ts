import { describe, expect, it } from "vitest";

import { anneeDas2Permise, anneesDas2Proposees } from "../annees-das2";

describe("années DAS2 proposées", () => {
  it("en 2026, ne propose pas 2025 (la route répondrait « Année invalide. »)", () => {
    expect(anneesDas2Proposees(2026)).toEqual([2026]);
  });
  it("en 2027, propose 2026 et 2027", () => {
    expect(anneesDas2Proposees(2027)).toEqual([2026, 2027]);
  });
  it("toute année proposée est acceptée par la route", () => {
    for (const a of [2025, 2026, 2027, 2030]) {
      for (const p of anneesDas2Proposees(a)) expect(anneeDas2Permise(p)).toBe(true);
    }
  });
});
