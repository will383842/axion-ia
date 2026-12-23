import { describe, expect, it } from "vitest";

import { lienResolu, sourcesDeRedirection } from "./outils/liens";

describe("l'outil de liens lit les redirections réellement servies", () => {
  it("voit une règle de regles-next.ts, et rien d'inventé", () => {
    expect(sourcesDeRedirection()).toContain("/observatoire-ia/participer");
    expect(lienResolu("/observatoire-ia/participer")).toBe(true);
    expect(lienResolu("/adresse-qui-n-existe-pas")).toBe(false);
  });
});
