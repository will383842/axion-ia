import { describe, expect, it } from "vitest";
import { ALL_KB_FACTS } from "../../../prisma/seeds/content-gen/seed-kb-facts";
import { TITRE_AFFICHABLE_MAX, titreAffichable } from "./titre-affichable";

describe("titreAffichable", () => {
  it("titre de ai-act-001 : coupe à la dernière proposition entière", () => {
    expect(
      titreAffichable(
        "L'AI Act européen (Règlement UE 2024/1689) est entré en vigueur le 1er août 2024, avec une application par étapes : prat…",
      ),
    ).toBe("L'AI Act européen (Règlement UE 2024/1689) est entré en vigueur le 1er août 2024");
  });

  it("un titre qui n'est pas coupé reste intact, même long", () => {
    for (const t of ["Part des entreprises qui utilisent l’IA", "Un mot ".repeat(20) + "fin"]) {
      expect(titreAffichable(t)).toBe(t);
    }
  });

  it("accepte « ... » comme « … »", () => {
    expect(titreAffichable("Un audit IA comprend cinq dimensions : gouvernance des don...")).toBe(
      "Un audit IA comprend cinq dimensions",
    );
  });

  it("s'arrête à la fin d'une phrase, pas au point d'une abréviation ni d'une adresse", () => {
    expect(
      titreAffichable(
        "Les données restent dans votre entreprise. Axion-IA.com ne les conserve pa…",
      ),
    ).toBe("Les données restent dans votre entreprise");
    expect(titreAffichable("Pour les outils, Axion-IA.com suit l'art. 13 du règlement euro…")).toBe(
      "Pour les outils, Axion-IA.com suit l'art. 13 du règlement",
    );
  });

  it("une virgule décimale, une liste entamée ou un complément de tête ne sont pas des limites", () => {
    expect(titreAffichable("Le marché français atteint 2,5 milliards d'euros chaque ann…")).toBe(
      "Le marché français atteint 2,5 milliards d'euros",
    );
    expect(titreAffichable("L'audit des données évalue 4 dimensions : exactitude, complét…")).toBe(
      "L'audit des données évalue 4 dimensions",
    );
    expect(
      titreAffichable("Selon Accenture Technology Vision 2024, les dirigeants pensent que l'I…"),
    ).toBe("Selon Accenture Technology Vision 2024, les dirigeants pensent");
  });

  it("sans limite propre : dernier mot entier, sans mot de liaison en suspens", () => {
    expect(titreAffichable("La gouvernance des données dans les entrepr…")).toBe(
      "La gouvernance des données",
    );
  });

  it("titres réellement importés : ni points de suspension, ni mot coupé, 90 caractères au plus", () => {
    for (const f of ALL_KB_FACTS) {
      const enBase = f.text.slice(0, 120).replace(/[.…]$/, "") + "…";
      const vu = titreAffichable(enBase);
      expect(vu, f.id).not.toMatch(/…|\.\.\.$/);
      expect(vu.length, f.id).toBeLessThanOrEqual(TITRE_AFFICHABLE_MAX);
      expect(vu.length, f.id).toBeGreaterThanOrEqual(25);
      expect(f.text.startsWith(vu), f.id).toBe(true);
      // Le caractère suivant du texte complet n'est ni une lettre ni un chiffre : le dernier mot est entier.
      expect(f.text.charAt(vu.length), f.id).not.toMatch(/[\p{L}\d]/u);
    }
  });
});
