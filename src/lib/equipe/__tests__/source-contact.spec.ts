import { describe, expect, it } from "vitest";
import { sourceContactDepuis } from "../source-contact";

describe("source de /contact depuis ?depuis=equipe-<slug>", () => {
  it("un slug de la forme attendue devient equipe-page:<slug>", () => {
    expect(sourceContactDepuis("equipe-gaelle-nantes")).toBe("equipe-page:gaelle-nantes");
    expect(sourceContactDepuis(["equipe-marie-lyon", "x"])).toBe("equipe-page:marie-lyon");
  });
  it("le suffixe -email des liens d'e-mail n'est pas un morceau du slug", () => {
    expect(sourceContactDepuis("equipe-gaelle-nantes-email")).toBe("equipe-page:gaelle-nantes");
    expect(sourceContactDepuis("equipe-email")).toBe("equipe-page:email");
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
});
