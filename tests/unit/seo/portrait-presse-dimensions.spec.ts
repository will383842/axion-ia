// Le portrait de la page presse est déclaré à la taille du vrai fichier : le navigateur réserve la bonne place.
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/app/[locale]/presse/page.tsx", "utf8");
const images = [
  ...source.matchAll(/src: "(\/illustrations\/[^"]+)"[\s\S]*?width: (\d+),\s*height: (\d+),/g),
].map((m) => ({ src: m[1]!, largeur: Number(m[2]), hauteur: Number(m[3]) }));

describe("page presse : dimensions du portrait déclarées", () => {
  it("le portrait est lu", () => {
    expect(images).toHaveLength(1);
  });

  it.each(images)("$src", async ({ src, largeur, hauteur }) => {
    const m = await sharp(`public${src}`).metadata();
    expect({ largeur, hauteur }).toEqual({ largeur: m.width, hauteur: m.height });
  });
});
