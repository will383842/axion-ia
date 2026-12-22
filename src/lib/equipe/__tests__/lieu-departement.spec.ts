import { describe, expect, it } from "vitest";
import { lieuDuDepartement } from "../lieu-departement";

describe("lieuDuDepartement (jamais « département NN »)", () => {
  it("chef-lieu puis nom du département", () => {
    expect(lieuDuDepartement("85")).toBe("La Roche-sur-Yon, Vendée");
    expect(lieuDuDepartement("29")).toBe("Quimper, Finistère");
  });
  it("Paris : le nom seul", () => {
    expect(lieuDuDepartement("75")).toBe("Paris");
  });
  it("Isère : le nom du département seul (chef-lieu non affiché)", () => {
    expect(lieuDuDepartement("38")).toBe("Isère");
  });
  it("code inconnu : null", () => {
    expect(lieuDuDepartement("99")).toBeNull();
    expect(lieuDuDepartement(null)).toBeNull();
  });
  it("aucune forme « département NN » dans les 95 départements", () => {
    for (let i = 1; i <= 95; i++) {
      const code = i === 20 ? "2A" : String(i).padStart(2, "0");
      const l = lieuDuDepartement(code);
      if (l) expect(l).not.toMatch(/\d/);
    }
  });
});
