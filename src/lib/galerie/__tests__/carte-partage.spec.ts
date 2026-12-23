import { describe, expect, it } from "vitest";

import { seraitRecadree, urlCartePartage, versionCartePartage } from "../carte-partage";

describe("seraitRecadree : formats que les réseaux coupent", () => {
  it.each([
    ["carré", 1080, 1080],
    ["affiche 9:16", 900, 1600],
    ["portrait 2:3", 1000, 1500],
    ["3:2", 1536, 1024],
    ["4:3", 1448, 1086],
    ["16:9", 1920, 1080],
    ["bandeau 2,63:1", 1600, 608],
  ])("%s : carte", (_, l, h) => expect(seraitRecadree(l, h)).toBe(true));

  it("1200 × 630 et presque : vrai fichier", () => {
    expect(seraitRecadree(1200, 630)).toBe(false);
    expect(seraitRecadree(1200, 627)).toBe(false);
  });

  it("taille inconnue : carte, qui ne coupe jamais", () => {
    expect(seraitRecadree(null, 630)).toBe(true);
    expect(seraitRecadree(0, 0)).toBe(true);
  });
});

describe("adresse", () => {
  it("porte l'extension et l'empreinte de l'image : elle change quand l'image change", () => {
    const a = urlCartePartage("https://axion-ia.com", "un-slug", "abc");
    expect(a).toBe(
      `https://axion-ia.com/api/og/galerie/un-slug.jpg?v=${versionCartePartage("abc")}`,
    );
    expect(urlCartePartage("https://axion-ia.com", "un-slug", "abd")).not.toBe(a);
  });
});
