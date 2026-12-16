import { describe, expect, it } from "vitest";
import { depuisDeLaFiche, liensContactFiche } from "../contact-fiche";

describe("liensContactFiche [E1b]", () => {
  it("interrupteur éteint : « Écrire à Axion-IA.com » vers /contact, puis l'appel", () => {
    const l = liensContactFiche({ slug: "marie-lyon", prenom: "Marie", contactPage: false });
    expect(l).toHaveLength(2);
    expect(l[0]).toMatchObject({
      libelle: "Écrire à Axion-IA.com",
      href: "/contact?depuis=equipe-marie-lyon",
      variante: "primaire",
    });
    expect(l[1]).toMatchObject({
      libelle: "Réserver un appel avec Axion-IA.com",
      href: "/appel?depuis=equipe-marie-lyon",
      variante: "contour",
    });
  });

  it("interrupteur allumé : « Écrire à Marie » vers la sous-page", () => {
    const l = liensContactFiche({ slug: "marie-lyon", prenom: "Marie", contactPage: true });
    expect(l[0]).toMatchObject({
      libelle: "Écrire à Marie",
      href: "/equipe/marie-lyon/contact",
      variante: "primaire",
    });
    expect(l[1]?.href).toBe("/appel?depuis=equipe-marie-lyon");
  });
});

describe("depuisDeLaFiche [E1b]", () => {
  it("slug court : equipe-<slug> et equipe-<slug>-email", () => {
    expect(depuisDeLaFiche("marie-lyon")).toBe("equipe-marie-lyon");
    expect(depuisDeLaFiche("marie-lyon", true)).toBe("equipe-marie-lyon-email");
  });
  it("slug de 70 caractères : equipe-page / equipe-page-email", () => {
    const slug = "a".repeat(70);
    expect(depuisDeLaFiche(slug)).toBe("equipe-page");
    expect(depuisDeLaFiche(slug, true)).toBe("equipe-page-email");
  });
  it("la limite de 60 caractères porte sur la valeur finale", () => {
    const slug = "a".repeat(52); // equipe- (7) + 52 = 59 ; + -email = 65
    expect(depuisDeLaFiche(slug)).toBe(`equipe-${slug}`);
    expect(depuisDeLaFiche(slug, true)).toBe("equipe-page-email");
  });
});
