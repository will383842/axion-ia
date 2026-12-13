import { describe, expect, it } from "vitest";
import { corrigerMarque } from "../corriger-marque";

describe("corrigerMarque", () => {
  it("ajoute .com", () => {
    expect(corrigerMarque("avec Axion-IA, j'accompagne")).toBe("avec Axion-IA.com, j'accompagne");
    expect(corrigerMarque("Axion-IA. Fin. Axion-IA")).toBe("Axion-IA.com. Fin. Axion-IA.com");
    expect(corrigerMarque("d’Axion-IA")).toBe("d’Axion-IA.com");
  });
  it("laisse intact ce qui est déjà correct", () => {
    expect(corrigerMarque("Axion-IA.com")).toBe("Axion-IA.com");
  });
  it("ne touche ni URL, ni e-mail, ni fichier", () => {
    for (const t of [
      "https://axion-ia.com/equipe",
      "www.axion-ia.com/equipe",
      "contact@axion-ia.com",
      "logo-Axion-IA.png",
      "https://www.Axion-IA/x",
      "Axion-IA.png",
    ]) {
      expect(corrigerMarque(t)).toBe(t);
    }
  });
});
