// Les dimensions déclarées dans l'ImageObject des pages « sites web » sont celles des vrais fichiers.
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/components/services/sites-web/SitesWebLandingPage.tsx", "utf8");
const images = [
  ...source.matchAll(/src: "(\/illustrations\/[^"]+)"[\s\S]*?width: (\d+),\s*height: (\d+),/g),
].map((m) => ({ src: m[1]!, largeur: Number(m[2]), hauteur: Number(m[3]) }));

describe("SitesWebLandingPage : dimensions des images déclarées", () => {
  it("les deux images sont lues", () => {
    expect(images).toHaveLength(2);
  });

  it.each(images)("$src", async ({ src, largeur, hauteur }) => {
    const m = await sharp(`public${src}`).metadata();
    expect({ largeur, hauteur }).toEqual({ largeur: m.width, hauteur: m.height });
  });
});
