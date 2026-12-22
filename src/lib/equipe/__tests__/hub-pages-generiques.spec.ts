import { describe, expect, it } from "vitest";
import { construireHubEquipe } from "../hub";

describe("liste « Les collaborateurs » : pages génériques", () => {
  it("une page générique rejoint la section des collaborateurs et la liste des indexables", () => {
    const hub = construireHubEquipe([], [], false, new Map(), [
      {
        slug: "alix",
        prenom: "Alix",
        departementCode: "85",
        ville: null,
        signeAt: new Date("2026-11-15T10:00:00Z"),
        provisoireEnLigneAt: new Date("2026-12-01T10:00:00Z"),
      },
    ]);
    const fiches = hub.sections.flatMap((s) => s.fiches);
    expect(fiches.some((f) => f.slug === "alix" && f.categorie === "apporteur")).toBe(true);
    expect(hub.indexables.some((i) => i.slug === "alix")).toBe(true);
  });
  it("sans page générique : rien ne change", () => {
    const hub = construireHubEquipe([], [], false);
    expect(hub.sections.flatMap((s) => s.fiches).some((f) => f.slug === "alix")).toBe(false);
  });
});
