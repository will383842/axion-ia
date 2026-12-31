import { describe, expect, it } from "vitest";
import { cheminApresAcces, lienAccesVers } from "../destination-acces";

const LIEN = `https://axion-ia.com/fr/portail/acces/${"a".repeat(64)}`;

describe("destination-acces (REFONTE-517)", () => {
  it("la destination connue se lit dans la table", () => {
    expect(cheminApresAcces(new URLSearchParams("vers=documents"))).toBe(
      "/portail/mon-espace/documents",
    );
  });

  it.each([
    "",
    "vers=https%3A%2F%2Fexemple.test",
    "vers=%2F%2Fexemple.test",
    "vers=documents%2F..%2F..",
    "vers=%252F%252F",
    "vers=documents&vers=documents",
    "vers=constructor",
  ])("« %s » rend l'accueil", (requete) => {
    expect(cheminApresAcces(new URLSearchParams(requete))).toBe("/portail/mon-espace");
  });

  it("ajoute la destination au lien personnel", () => {
    expect(lienAccesVers(LIEN, "documents")).toBe(`${LIEN}?vers=documents`);
    expect(lienAccesVers(`${LIEN}?vers=documents`, "documents")).toBe(`${LIEN}?vers=documents`);
  });

  it("laisse le lien de repli et une valeur illisible tels quels", () => {
    const repli = "https://axion-ia.com/fr/portail/mon-espace";
    expect(lienAccesVers(repli, "documents")).toBe(repli);
    expect(lienAccesVers("pas une adresse", "documents")).toBe("pas une adresse");
  });
});
