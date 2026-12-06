// B3a1 : l'invitation à créer sa page (et ses rappels) est une sollicitation facultative.
import { describe, expect, it } from "vitest";

import { estSollicitationSoumiseAOpposition } from "../verdict-envoi";

describe("apporteur-page-invitation", () => {
  it("est soumise à l'opposition", () => {
    expect(estSollicitationSoumiseAOpposition("apporteur-page-invitation", {})).toBe(true);
  });
});
