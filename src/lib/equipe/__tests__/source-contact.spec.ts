import { describe, expect, it } from "vitest";
import { sourceContactDepuis } from "../source-contact";

describe("source de /contact depuis ?depuis=equipe-<slug>", () => {
  it("un slug de la forme attendue devient equipe-page:<slug>", () => {
    expect(sourceContactDepuis("equipe-gaelle-nantes")).toBe("equipe-page:gaelle-nantes");
    expect(sourceContactDepuis(["equipe-marie-lyon", "x"])).toBe("equipe-page:marie-lyon");
  });
  it("jamais de valeur brute : tout le reste garde /contact", () => {
    for (const v of [
      undefined,
      "",
      "equipe-",
      "equipe-Gaelle",
      "equipe-a b",
      "equipe-a_b",
      "equipe--x",
      "equipe-x-",
      "equipe-<script>",
      "equipe:pirate",
      "autre-gaelle",
      `equipe-${"a".repeat(121)}`,
    ])
      expect(sourceContactDepuis(v)).toBe("/contact");
  });
  it("relais-equipe (renvoi d'une fiche) : source neutre, jamais un rattachement à une personne", () => {
    expect(sourceContactDepuis("relais-equipe")).toBe("relais-equipe");
    expect(sourceContactDepuis(["relais-equipe", "x"])).toBe("relais-equipe");
    for (const v of ["relais-equipe-x", "relais-equipe ", "Relais-Equipe", "equipe-page:x"])
      expect(sourceContactDepuis(v)).toBe("/contact");
    expect(sourceContactDepuis("relais-equipe")).not.toMatch(/^equipe-page:/);
  });
});
