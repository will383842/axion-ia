import { describe, expect, it } from "vitest";
import { construireHubEquipe } from "../hub";

const alix = {
  slug: "alix",
  prenom: "Alix",
  departementCode: "85",
  ville: null,
  accord: "n" as const,
  signeAt: new Date("2026-11-15T10:00:00Z"),
  provisoireEnLigneAt: new Date("2026-12-01T10:00:00Z"),
};

describe("liste « Les collaborateurs » : pages génériques", () => {
  it("coupe-circuit éteint : la page générique est dans les sections ET dans l'ItemList", () => {
    const hub = construireHubEquipe([], [], false, new Map(), [alix], true);
    const fiches = hub.sections.flatMap((s) => s.fiches);
    expect(fiches.some((f) => f.slug === "alix" && f.categorie === "apporteur")).toBe(true);
    expect(hub.indexables.some((i) => i.slug === "alix")).toBe(true);
  });
  it("coupe-circuit actionné : dans les sections, absente de l'ItemList", () => {
    const hub = construireHubEquipe([], [], false, new Map(), [alix], false);
    expect(hub.sections.flatMap((s) => s.fiches).some((f) => f.slug === "alix")).toBe(true);
    expect(hub.indexables.some((i) => i.slug === "alix")).toBe(false);
    // Valeur par défaut = indexée (le coupe-circuit seul la retire).
    const defaut = construireHubEquipe([], [], false, new Map(), [alix]);
    expect(defaut.indexables.some((i) => i.slug === "alix")).toBe(true);
    expect(defaut.total).toBe(hub.total);
  });
  it("sans page générique : rien ne change", () => {
    const hub = construireHubEquipe([], [], false);
    expect(hub.sections.flatMap((s) => s.fiches).some((f) => f.slug === "alix")).toBe(false);
  });
});
