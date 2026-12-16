import { describe, it, expect } from "vitest";
import { titrePageAvecVille } from "../titre-page-ville";

describe("titrePageAvecVille — titres déjà en base distingués au rendu", () => {
  it("rend la ville à un metaTitle tronqué qui l'a perdue", () => {
    const t = titrePageAvecVille({
      metaTitle: "Automatiser la gestion des devis de votre PME",
      title: "Automatiser la gestion des devis de votre PME à Lyon",
      nomVille: "Lyon",
    });
    expect(t.endsWith("Lyon")).toBe(true);
    expect(t.length).toBeLessThanOrEqual(60);
  });

  it("laisse intact un metaTitle qui porte déjà la ville (accents et casse ignorés)", () => {
    expect(
      titrePageAvecVille({
        metaTitle: "IA pour PME à Saint-Étienne",
        title: "x",
        nomVille: "Saint-Etienne",
      }),
    ).toBe("IA pour PME à Saint-Étienne");
  });

  it("sans ville ou sans metaTitle : valeur d'origine", () => {
    expect(titrePageAvecVille({ metaTitle: "A", title: "B", nomVille: null })).toBe("A");
    expect(titrePageAvecVille({ metaTitle: null, title: "B", nomVille: null })).toBe("B");
  });
});
