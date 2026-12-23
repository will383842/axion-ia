import { describe, expect, it } from "vitest";

import { badgeCollaborateurs } from "./badges-collaborateurs";

describe("badgeCollaborateurs", () => {
  it("pastille « À valider : N » sur l'entrée Collaborateurs seulement, absente à zéro", () => {
    expect(badgeCollaborateurs("/x/collaborateurs", "/x", { aValider: 2 })).toEqual({
      count: 2,
      tone: "warn",
      label: "À valider : 2",
    });
    expect(badgeCollaborateurs("/x/collaborateurs/a-valider", "/x", { aValider: 2 })).toBeNull();
    expect(badgeCollaborateurs("/x/collaborateurs", "/x", { aValider: 0 })).toBeNull();
    expect(badgeCollaborateurs("/x/collaborateurs", "/x", undefined)).toBeNull();
  });
});
