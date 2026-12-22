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

describe("titrePageAvecVille — villes à article", () => {
  it("« au Havre » / « aux Sables-d'Olonne » à la jonction", () => {
    const t = titrePageAvecVille({
      metaTitle: "IA pour les PME",
      title: "x",
      nomVille: "Le Havre",
    });
    expect(t).toBe("IA pour les PME au Havre");
    expect(
      titrePageAvecVille({
        metaTitle: "IA pour les PME",
        title: "x",
        nomVille: "Les Sables-d'Olonne",
      }),
    ).toBe("IA pour les PME aux Sables-d'Olonne");
  });

  it("ne duplique pas une ville déjà nommée avec sa préposition", () => {
    expect(
      titrePageAvecVille({
        metaTitle: "IA pour les PME au Havre",
        title: "x",
        nomVille: "Le Havre",
      }),
    ).toBe("IA pour les PME au Havre");
    expect(
      titrePageAvecVille({
        metaTitle: "Former ses équipes aux Mureaux",
        title: "x",
        nomVille: "Les Mureaux",
      }),
    ).toBe("Former ses équipes aux Mureaux");
  });

  it("cherche le mot entier : « Eu » n'est pas dans « Europe »", () => {
    const t = titrePageAvecVille({ metaTitle: "IA en Europe", title: "x", nomVille: "Eu" });
    expect(t).toBe("IA en Europe à Eu");
  });
});

describe("titrePageAvecVille — règle de titre unique (45 caractères au plus, sans coupe)", () => {
  it("préfère la forme titre + « à <Ville> » de 45 caractères au plus", () => {
    const t = titrePageAvecVille({
      metaTitle: "Automatiser vos devis clients",
      title: "Automatiser vos devis clients : le guide complet des dirigeants à Lyon",
      nomVille: "Lyon",
    });
    expect(t).toBe("Automatiser vos devis clients à Lyon");
    expect(t.length).toBeLessThanOrEqual(45);
  });

  it("au-delà de 45 caractères : l'ancien comportement reste (titre, puis coupe à 60)", () => {
    const t = titrePageAvecVille({
      metaTitle: "Automatiser la gestion des devis de votre PME",
      title: "Automatiser la gestion des devis de votre PME à Lyon",
      nomVille: "Lyon",
    });
    expect(t).toBe("Automatiser la gestion des devis de votre PME à Lyon");
  });
});
