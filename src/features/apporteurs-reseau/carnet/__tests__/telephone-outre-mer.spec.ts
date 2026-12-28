/** Relecture 5393-A : un numéro d'outre-mer n'a qu'une forme, écrit à la française ou avec son indicatif. */
import { describe, expect, it } from "vitest";

import { normaliserTelephone } from "../../ma-liste";

describe("numéros d'outre-mer", () => {
  it.each([
    ["0262 12 34 56", "+262262123456"],
    ["0692 12 34 56", "+262692123456"],
    ["0639 12 34 56", "+262639123456"],
    ["0690 12 34 56", "+590690123456"],
    ["0694 12 34 56", "+594694123456"],
    ["0696 12 34 56", "+596696123456"],
  ])("%s", (national, international) => {
    expect(normaliserTelephone(national)).toBe(international);
    expect(normaliserTelephone(international)).toBe(international);
  });

  it("la métropole ne change pas", () => {
    expect(normaliserTelephone("06 12 34 56 78")).toBe("+33612345678");
  });
});
