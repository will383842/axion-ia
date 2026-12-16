import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import manifest from "../../../src/app/manifest";

const RACINE = process.cwd();
const lire = (p: string) => readFileSync(join(RACINE, p));

// Empreintes du fichier officiel d'icône d'appli (branche
// docs/plaquette-images-reference : docs/images/icon.png et apple.png).
const EMPREINTE_ICON = "8c9279b18f98860412f2eae08c718205";
const EMPREINTE_APPLE = "60374c706da2e331d4e30635a6924af6";
const md5 = (b: Buffer) => createHash("md5").update(b).digest("hex");

describe("icônes et manifeste", () => {
  it("icon.png et apple-icon.png sont le fichier officiel, pas un A redessiné", () => {
    expect(md5(lire("src/app/icon.png"))).toBe(EMPREINTE_ICON);
    expect(md5(lire("src/app/apple-icon.png"))).toBe(EMPREINTE_APPLE);
  });

  it("apple-touch-icon fait 180 et l'icône du manifeste 512", async () => {
    const apple = await sharp(lire("src/app/apple-icon.png")).metadata();
    expect([apple.width, apple.height]).toEqual([180, 180]);
    const grande = await sharp(lire("public/icons/icon-512.png")).metadata();
    expect([grande.width, grande.height]).toEqual([512, 512]);
  });

  it("l'icône 512 dérive de icon.png (même image, rééchantillonnée)", async () => {
    const attendu = await sharp(lire("src/app/icon.png"))
      .resize(512, 512, { kernel: "lanczos3" })
      .raw()
      .toBuffer();
    const reel = await sharp(lire("public/icons/icon-512.png")).raw().toBuffer();
    expect(reel.length).toBe(attendu.length);
    let ecart = 0;
    for (let i = 0; i < reel.length; i++) ecart += Math.abs(reel[i]! - attendu[i]!);
    expect(ecart / reel.length).toBeLessThan(2);
  });

  it("le favicon.ico embarque 16 et 32, dérivés de l'icône officielle", async () => {
    const ico = lire("src/app/favicon.ico");
    const n = ico.readUInt16LE(4);
    expect(n).toBeGreaterThanOrEqual(2);
    const refs = await sharp(lire("src/app/icon.png")).resize(32, 32).raw().toBuffer();
    for (let i = 0; i < n; i++) {
      const taille = ico.readUInt32LE(6 + i * 16 + 8);
      const decal = ico.readUInt32LE(6 + i * 16 + 12);
      const png = ico.subarray(decal, decal + taille);
      const m = await sharp(png).metadata();
      if (m.width !== 32) continue;
      const brut = await sharp(png).raw().toBuffer();
      let e = 0;
      for (let j = 0; j < brut.length; j++) e += Math.abs(brut[j]! - refs[j]!);
      expect(e / brut.length).toBeLessThan(12);
    }
  });

  it("le manifeste déclare 512, 192, 180, thème encre, et le nom en entier", () => {
    const m = manifest();
    expect(m.theme_color).toBe("#14100e");
    const tailles = (m.icons ?? []).map((i) => i.sizes);
    expect(tailles).toEqual(expect.arrayContaining(["512x512", "192x192", "180x180"]));
    expect(m.short_name).toBe("Axion-IA.com");
    expect(m.name).toMatch(/^Axion-IA\.com/);
    const texte = JSON.stringify(m).toLowerCase();
    for (const interdit of ["apporteur", "indépendant", "réseau", "commercial"]) {
      expect(texte).not.toContain(interdit);
    }
  });

  it("aucun fichier d'icône ne pèse lourd (budget JS inchangé : statiques seulement)", () => {
    expect(lire("public/icons/icon-512.png").length).toBeLessThan(60_000);
  });
});
