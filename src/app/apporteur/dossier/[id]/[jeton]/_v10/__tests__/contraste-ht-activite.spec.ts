// Recette finale D4 : « HT » à 18 px à côté du grand montant du bloc vert de « Mon activité ». Le safran
// n'y atteint que 4,4 pour 1 : la petite unité prend l'ivoire. Le grand montant, lui, reste safran.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/apporteur/espace-apporteur.css", "utf8");
const jetons = readFileSync("src/app/globals.css", "utf8");
const couleur = (nom: string) =>
  new RegExp(`--color-${nom}:\\s*(#[0-9a-fA-F]{6})`).exec(jetons)![1]!;
const luminance = (hex: string) => {
  const [r, v, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * v! + 0.0722 * b!;
};
const contraste = (a: string, b: string) => {
  const [haut, bas] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (haut! + 0.05) / (bas! + 0.05);
};

describe("« HT » sur le bloc vert", () => {
  it("la petite unité a sa couleur, à 4,5 pour 1 au moins", () => {
    const regle =
      /\[data-fond="vert"\] \.sb-montant small \{\s*color: var\(--color-([a-z-]+)\);/.exec(css);
    expect(regle).not.toBeNull();
    expect(contraste(couleur(regle![1]!), couleur("pep-vert"))).toBeGreaterThanOrEqual(4.5);
  });
});
