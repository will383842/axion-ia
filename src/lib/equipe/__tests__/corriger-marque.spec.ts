import { describe, expect, it } from "vitest";
import { corrigerMarque } from "../corriger-marque";

describe("corrigerMarque", () => {
  it("ajoute .com", () => {
    expect(corrigerMarque("avec Axion-IA, j'accompagne")).toBe("avec Axion-IA.com, j'accompagne");
    expect(corrigerMarque("Axion-IA. Fin. Axion-IA")).toBe("Axion-IA.com. Fin. Axion-IA.com");
    expect(corrigerMarque("d’Axion-IA")).toBe("d’Axion-IA.com");
  });
  it("est insensible à la casse et rend la forme canonique", () => {
    expect(corrigerMarque("chez axion-ia et AXION-IA")).toBe("chez Axion-IA.com et Axion-IA.com");
    expect(corrigerMarque("Axion-IA-xxx")).toBe("Axion-IA.com-xxx");
    expect(corrigerMarque("Axion-IA/x")).toBe("Axion-IA.com/x");
    expect(corrigerMarque("fin.Axion-IA")).toBe("fin.Axion-IA.com");
    expect(corrigerMarque("-Axion-IA")).toBe("-Axion-IA.com");
  });
  it("gère les retours à la ligne", () => {
    expect(corrigerMarque("Merci à axion-ia\nAxion-IA\r\nfin Axion-IA")).toBe(
      "Merci à Axion-IA.com\nAxion-IA.com\r\nfin Axion-IA.com",
    );
  });
  it("est idempotente", () => {
    for (const t of [
      "avec Axion-IA, oui",
      "axion-ia",
      "Axion-IA-xxx",
      "Axion-IA.com",
      "a.Axion-IA",
    ]) {
      const une = corrigerMarque(t);
      expect(corrigerMarque(une)).toBe(une);
      expect(une).not.toContain(".com.com");
    }
  });
  it("laisse intact ce qui est déjà correct", () => {
    expect(corrigerMarque("Axion-IA.com")).toBe("Axion-IA.com");
    expect(corrigerMarque("axion-ia.com")).toBe("axion-ia.com");
  });
  it("ne touche ni URL, ni e-mail, ni fichier, ni domaine", () => {
    for (const t of [
      "https://axion-ia.com/equipe",
      "www.axion-ia.com/equipe",
      "contact@axion-ia.com",
      "logo-Axion-IA.png",
      "axion-ia-logo.png",
      "dossier/axion-ia.pdf",
      "https://www.Axion-IA/x",
      "https://x.fr/axion-ia",
      "x.fr/axion-ia",
      "Axion-IA.png",
      "axion-ia.fr",
    ]) {
      expect(corrigerMarque(t)).toBe(t);
    }
  });
  it("ne touche pas un fragment d'un autre mot", () => {
    expect(corrigerMarque("Axion-IAble")).toBe("Axion-IAble");
  });

  it("reste rapide sur un jeton hostile sans blanc", () => {
    const t0 = performance.now();
    corrigerMarque("axion-ia-".repeat(2000));
    expect(performance.now() - t0).toBeLessThan(200);
  });
  it("est linéaire (n=2000 < 4 × n=1000 + marge)", () => {
    const mesure = (n: number) => {
      const t = "axion-ia-".repeat(n);
      corrigerMarque(t);
      const d = performance.now();
      corrigerMarque(t);
      return performance.now() - d;
    };
    const t1 = mesure(1000);
    const t2 = mesure(2000);
    expect(t2).toBeLessThan(4 * t1 + 50);
  });
});
