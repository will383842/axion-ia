import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { xmpCredit } from "@/server/epingles/xmp";
import { imageImportService } from "@/server/image-bank/services/image-import.service";

const tiers = {
  genre: "tiers",
  photographe: "Jeanne <Photo> & Fils",
  urlPhoto: "https://unsplash.com/photos/abc",
  licence: "unsplash",
} as const;

describe("xmpCredit (pure)", () => {
  it("image maison : les cinq champs, sans année ni DigitalSourceType", () => {
    const x = xmpCredit({ genre: "maison" }, "aucune");
    expect(x).toContain("<dc:creator>");
    expect(x).toContain("<photoshop:Credit>AXION IA SAS</photoshop:Credit>");
    expect(x).toContain("© AXION IA SAS — CC BY 4.0");
    expect(x).toContain("<xmpRights:WebStatement>https://creativecommons.org/licenses/by/4.0/");
    expect(x).toContain("plus:LicensorURL");
    // Les espaces de noms XML (w3.org/1999/…) portent une année : seules les VALEURS comptent.
    expect(x.replace(/xmlns:\w+="[^"]*"/g, "")).not.toMatch(/\b(19|20)\d{2}\b/);
    expect(x).not.toMatch(/DigitalSourceType|digitalsourcetype/i);
  });
  it("personne : tous droits réservés", () => {
    expect(xmpCredit({ genre: "maison" }, "williams")).toContain("tous droits réservés");
  });
  it("tiers : photographe crédité, jamais CC BY ni « Axion détenteur » du droit", () => {
    const x = xmpCredit(tiers, "aucune");
    expect(x).toContain("Jeanne &lt;Photo&gt; &amp; Fils");
    expect(x).toContain("licence Unsplash");
    expect(x).toContain("https://unsplash.com/license");
    expect(x).not.toContain("CC BY");
    expect(x).not.toContain("creativecommons");
    expect(x).not.toMatch(/© AXION IA SAS/);
  });
  it("retire U+FFFE, U+FFFF, contrôles et demi-paires, garde les émojis entiers et les accents", () => {
    const sale = {
      genre: "tiers",
      photographe: "Zoé\uFFFE\uFFFF\u0001 \uD83D\uDE00 \uD83D et \uDE00 Photo",
      urlPhoto: "https://unsplash.com/photos/abc",
      licence: "unsplash",
    } as const;
    const x = xmpCredit(sale, "aucune");
    expect(x).not.toMatch(/[\uFFFE\uFFFF\u0001]/);
    expect(x).toContain("Zoé \uD83D\uDE00  et  Photo");
    // XML bien formé : plus aucune demi-paire.
    expect(x).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });
  it("est déterministe (pure)", () => {
    expect(xmpCredit(tiers, "aucune")).toBe(xmpCredit(tiers, "aucune"));
  });
});

describe("XMP relu dans le fichier produit par l'import (Sharp réel)", () => {
  it("crédit présent, GPS absent ; sans xmp : aucune métadonnée (comportement inchangé)", async () => {
    const dossier = mkdtempSync(join(tmpdir(), "xmp-"));
    const ancien = process.env.IMAGE_BANK_STORAGE_PATH;
    const ancienEnv = process.env.NODE_ENV;
    process.env.IMAGE_BANK_STORAGE_PATH = dossier;
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      const source = await sharp({
        create: { width: 1000, height: 1500, channels: 3, background: "#c24a1b" },
      })
        .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "45/1 0/1 0/1" } })
        .png()
        .toBuffer();
      const xmp = xmpCredit({ genre: "maison" }, "aucune");
      const avec = await imageImportService.importImage({
        buffer: source,
        mimetype: "image/png",
        originalFilename: "x.png",
        xmp,
      });
      const sans = await imageImportService.importImage({
        buffer: source,
        mimetype: "image/png",
        originalFilename: "x.png",
      });
      for (const f of ["image-md.webp", "image-md.avif", "thumb.webp", "og.webp"]) {
        const meta = await sharp(join(dossier, avec.uuid, f)).metadata();
        const lu = meta.xmp?.toString("utf8") ?? "";
        expect(lu, f).toContain("AXION IA SAS");
        expect(lu, f).toContain("photoshop:Credit");
        expect(meta.exif, f).toBeUndefined();
        const metaSans = await sharp(join(dossier, sans.uuid, f)).metadata();
        expect(metaSans.xmp, f).toBeUndefined();
        expect(metaSans.exif, f).toBeUndefined();
      }
    } finally {
      process.env.IMAGE_BANK_STORAGE_PATH = ancien;
      (process.env as Record<string, string | undefined>).NODE_ENV = ancienEnv;
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});
