import { describe, expect, it } from "vitest";
import { complementPartie, nomPartie, PARTIE_COMPLEMENT, PARTIE_NOM } from "./parties-labels";

describe("libellé de notre partie selon la pièce", () => {
  it("sur un devis, notre partie est « Axion-IA.com »", () => {
    expect(nomPartie("axionia", "devis")).toBe("Axion-IA.com");
    expect(complementPartie("axionia", "devis")).toBe("à Axion-IA.com");
  });

  it("sur un devis, les autres parties gardent leur libellé", () => {
    expect(nomPartie("client", "devis")).toBe("Client");
    expect(complementPartie("client", "devis")).toBe("au client");
  });

  it.each([
    "convention_formation",
    "convention_tripartite",
    "contrat_formation",
    "mandat_opco",
    "lettre_mission",
    "contrat_sous_traitance",
    "contrat_travail",
  ])("%s garde « Organisme de formation »", (type) => {
    expect(nomPartie("axionia", type)).toBe("Organisme de formation");
    expect(complementPartie("axionia", type)).toBe("à l'organisme de formation");
  });

  it("les tables communes ne changent pas", () => {
    expect(PARTIE_NOM.axionia).toBe("Organisme de formation");
    expect(PARTIE_COMPLEMENT.axionia).toBe("à l'organisme de formation");
  });
});
