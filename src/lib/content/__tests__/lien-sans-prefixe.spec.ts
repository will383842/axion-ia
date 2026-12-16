/**
 * Lien interne déjà préfixé (`/fr/blog/x`) passé au `Link` de next-intl : le
 * composant ajoute son propre préfixe et le visiteur atterrit sur `/fr/fr/blog/x` (404).
 * `lienSansPrefixeLangue` ramène un href vers la forme que le `Link` attend.
 */
import { describe, expect, it } from "vitest";

import { lienSansPrefixeLangue } from "../liens-internes";

describe("lienSansPrefixeLangue", () => {
  it("retire le préfixe de langue d'un lien enregistré avec", () => {
    expect(lienSansPrefixeLangue("/fr/blog/mon-article")).toBe("/blog/mon-article");
    expect(lienSansPrefixeLangue("/en/guides/guide-x")).toBe("/guides/guide-x");
  });
  it("retire un préfixe doublé déjà présent", () => {
    expect(lienSansPrefixeLangue("/fr/fr/blog/mon-article")).toBe("/blog/mon-article");
  });
  it("conserve requête et ancre", () => {
    expect(lienSansPrefixeLangue("/fr/blog/x?a=1#y")).toBe("/blog/x?a=1#y");
  });
  it("ramène /fr seul à la racine", () => {
    expect(lienSansPrefixeLangue("/fr")).toBe("/");
  });
  it("ne touche ni un lien sans préfixe, ni un externe, ni un faux ami", () => {
    expect(lienSansPrefixeLangue("/blog/x")).toBe("/blog/x");
    expect(lienSansPrefixeLangue("https://exemple.fr/fr/blog/x")).toBe(
      "https://exemple.fr/fr/blog/x",
    );
    expect(lienSansPrefixeLangue("//cdn.exemple.fr/fr/x")).toBe("//cdn.exemple.fr/fr/x");
    expect(lienSansPrefixeLangue("/frais/x")).toBe("/frais/x");
  });
});
