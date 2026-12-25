import { describe, expect, it } from "vitest";
import { aContenuVisible, classerTraductionEn } from "../traduction-en";

describe("traduction-en", () => {
  it("tout vide, ou texte sans contenu visible = vide", () => {
    expect(classerTraductionEn({})).toBe("vide");
    expect(classerTraductionEn({ title: "", slug: "", body: "<p></p>" })).toBe("vide");
    expect(classerTraductionEn({ body: "<p>&nbsp;</p><p> </p>", excerpt: "  " })).toBe("vide");
  });
  it("une image compte comme contenu", () => {
    expect(aContenuVisible('<p><img src="https://x.test/a.png"></p>')).toBe(true);
    expect(aContenuVisible("<p>&nbsp;</p>")).toBe(false);
  });
  it("titre + adresse + texte = complète", () => {
    expect(
      classerTraductionEn({ title: "Hello", slug: "hello", body: "<p>Bonjour monde</p>" }),
    ).toBe("complete");
  });
  it("le reste = partielle", () => {
    expect(classerTraductionEn({ title: "Hello" })).toBe("partielle");
    expect(classerTraductionEn({ metaTitle: "Seo" })).toBe("partielle");
    expect(classerTraductionEn({ title: "a", slug: "a", body: "<p></p>" })).toBe("partielle");
  });
});
