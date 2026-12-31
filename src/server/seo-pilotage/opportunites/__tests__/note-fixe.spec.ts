import { describe, expect, it } from "vitest";

import { libellePriorite } from "../score";

describe("note des pistes", () => {
  it("« jamais affichée » est dite fixe ; les autres gardent leur note", () => {
    expect(libellePriorite("f", "0,5")).toBe("0,5 (note fixe)");
    expect(libellePriorite("b", "0,5")).toBe("0,5");
  });
});
