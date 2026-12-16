import { describe, expect, it } from "vitest";

import { idVisuelActuel, specVisuel } from "../zones";

describe("anciens identifiants de visuels (lot 8 : formats du module d'images)", () => {
  it.each([
    ["facebook", "banniere-ordinateur", "couverture"],
    ["facebook", "banniere-telephone", "couverture"],
    ["linkedin", "banniere-ordinateur", "banniere"],
    ["linkedin", "banniere-telephone", "banniere"],
  ] as const)("%s/%s mène à %s, sans 404", (reseau, ancien, actuel) => {
    expect(idVisuelActuel(reseau, ancien)).toBe(actuel);
    expect(specVisuel(reseau, ancien)?.id).toBe(actuel);
  });

  it("un identifiant d'aujourd'hui passe tel quel", () => {
    expect(idVisuelActuel("instagram", "publication-epinglee")).toBe("publication-epinglee");
  });
});
