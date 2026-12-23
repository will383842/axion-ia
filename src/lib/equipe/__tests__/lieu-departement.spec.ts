import { describe, expect, it } from "vitest";
import { lieuDuDepartement } from "../lieu-departement";

describe("lieuDuDepartement (nom du département seul, jamais de chef-lieu)", () => {
  it("le nom du département, sans chef-lieu", () => {
    expect(lieuDuDepartement("85")).toBe("Vendée");
    expect(lieuDuDepartement("29")).toBe("Finistère");
    expect(lieuDuDepartement("38")).toBe("Isère");
    expect(lieuDuDepartement("75")).toBe("Paris");
  });
  it("un code d'un seul chiffre est normalisé", () => {
    expect(lieuDuDepartement("1")).toBe(lieuDuDepartement("01"));
  });
  it("code inconnu : null", () => {
    expect(lieuDuDepartement("99")).toBeNull();
    expect(lieuDuDepartement(null)).toBeNull();
  });
  it("aucune forme « département NN » ni virgule dans les 95 départements", () => {
    for (let i = 1; i <= 95; i++) {
      const code = i === 20 ? "2A" : String(i).padStart(2, "0");
      const l = lieuDuDepartement(code);
      if (l) {
        expect(l).not.toMatch(/\d/);
        expect(l).not.toContain(",");
      }
    }
  });
});
