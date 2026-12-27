// Échappement CSV : un nombre négatif reste un nombre, une formule reste neutralisée.
import { describe, expect, it } from "vitest";

import { csvEscape } from "../csv";

describe("csvEscape", () => {
  it("laisse un nombre négatif à virgule tel quel", () => {
    expect(csvEscape("-150,50")).toBe('"-150,50"');
  });

  it("neutralise les formules, même avec une virgule", () => {
    for (const formule of ["=1,5", "-1,5+cmd", "@1,2", "-SUM(A1,2)", "+1,2|x"]) {
      expect(csvEscape(formule)).toBe(`"'${formule}"`);
    }
  });
});
