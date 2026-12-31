import { describe, expect, it } from "vitest";

import { telephoneAffiche } from "./telephone-affiche";

describe("telephoneAffiche", () => {
  it.each([
    ["+33743613873", "07 43 61 38 73"],
    ["+33 7 43 61 38 73", "07 43 61 38 73"],
    ["0033743613873", "07 43 61 38 73"],
    ["07.43.61.38.73", "07 43 61 38 73"],
    ["+32 2 123 45 67", "+32 2 123 45 67"],
    ["", ""],
  ])("« %s » → « %s »", (brut, lu) => {
    expect(telephoneAffiche(brut)).toBe(lu);
  });
});
