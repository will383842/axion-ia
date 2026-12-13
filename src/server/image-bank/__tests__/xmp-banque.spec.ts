import sharp, { type WebpOptions } from "sharp";
import { describe, expect, it } from "vitest";
import { copyrightNoticeBanque, xmpBanque } from "../xmp-banque";
import { ajouterXmpWebp, lireXmpWebp } from "../xmp-webp";

const CREDIT = {
  creditText: "Axion IA SAS",
  copyrightNotice: copyrightNoticeBanque("Axion IA SAS", 2026),
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  ficheUrl: "https://axion-ia.com/fr/galerie/axion-ia-exemple-carre",
};

async function webpDeTest(options: WebpOptions, alpha = false): Promise<Buffer> {
  const w = 96;
  const h = 64;
  const canaux = alpha ? 4 : 3;
  const brut = Buffer.alloc(w * h * canaux);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * canaux;
      brut[i] = (x * 255) / w;
      brut[i + 1] = (y * 255) / h;
      brut[i + 2] = (x * y) % 256;
      if (alpha) brut[i + 3] = x < w / 2 ? 255 : 128;
    }
  }
  return sharp(brut, { raw: { width: w, height: h, channels: canaux } })
    .webp(options)
    .toBuffer();
}

async function pixels(buf: Buffer): Promise<Buffer> {
  return sharp(buf).ensureAlpha().raw().toBuffer();
}

describe("xmpBanque", () => {
  const xmp = xmpBanque(CREDIT);

  it("porte les cinq champs de crédit et de licence", () => {
    expect(xmp).toContain(`<xmpRights:WebStatement>${CREDIT.licenseUrl}</xmpRights:WebStatement>`);
    expect(xmp).toContain(`<plus:LicensorURL>${CREDIT.ficheUrl}</plus:LicensorURL>`);
    expect(xmp).toContain("<photoshop:Credit>Axion IA SAS</photoshop:Credit>");
    expect(xmp).toContain("© 2026 Axion IA SAS — Licence CC BY 4.0");
    expect(xmp).toContain("<dc:creator><rdf:Seq><rdf:li>Axion IA SAS</rdf:li>");
  });

  it("n'écrit ni DigitalSourceType, ni GPS, ni appareil", () => {
    expect(xmp).not.toMatch(/DigitalSourceType/i);
    expect(xmp).not.toMatch(/GPS|exif:|tiff:/i);
  });

  it("échappe le XML", () => {
    const x = xmpBanque({ ...CREDIT, creditText: `A & B <"c">` });
    expect(x).toContain("A &amp; B &lt;&quot;c&quot;&gt;");
  });
});

describe("ajouterXmpWebp", () => {
  const xmp = xmpBanque(CREDIT);
  const cas: Array<[string, WebpOptions, boolean]> = [
    ["avec perte", { quality: 80 }, false],
    ["avec perte et alpha", { quality: 80 }, true],
    ["sans perte", { lossless: true }, false],
    ["sans perte et alpha", { lossless: true }, true],
  ];

  it.each(cas)(
    "relit les cinq champs et laisse les pixels identiques (%s)",
    async (_n, opts, alpha) => {
      const source = await webpDeTest(opts, alpha);
      const sortie = ajouterXmpWebp(source, xmp);

      // Relecture par Sharp (libvips), pas par notre propre lecteur.
      const meta = await sharp(sortie).metadata();
      const lu = meta.xmp?.toString("utf8") ?? "";
      expect(lu).toContain(CREDIT.licenseUrl);
      expect(lu).toContain(CREDIT.ficheUrl);
      expect(lu).toContain("<photoshop:Credit>Axion IA SAS</photoshop:Credit>");
      expect(lu).toContain(CREDIT.copyrightNotice);
      expect(lu).toContain("<dc:creator>");
      expect(lu).not.toMatch(/DigitalSourceType/i);
      expect(lu).not.toMatch(/GPS/i);
      expect(meta.exif).toBeUndefined();

      // Mêmes dimensions, mêmes pixels : le décodage est identique, octet pour octet.
      const metaSource = await sharp(source).metadata();
      expect([meta.width, meta.height]).toEqual([metaSource.width, metaSource.height]);
      expect(meta.hasAlpha).toBe(metaSource.hasAlpha);
      expect((await pixels(sortie)).equals(await pixels(source))).toBe(true);
    },
  );

  it("est idempotent : un second passage remplace le paquet, ne le double pas", async () => {
    const source = await webpDeTest({ quality: 80 });
    const une = ajouterXmpWebp(source, xmp);
    const deux = ajouterXmpWebp(une, xmp);
    expect(deux.equals(une)).toBe(true);
    const autre = ajouterXmpWebp(une, xmpBanque({ ...CREDIT, creditText: "Autre" }));
    expect(lireXmpWebp(autre)).toContain("Autre");
    expect(autre.toString("latin1").match(/XMP /g)?.length).toBe(1);
  });

  it("la taille RIFF déclarée est exacte", async () => {
    const sortie = ajouterXmpWebp(await webpDeTest({ quality: 80 }), xmp);
    expect(sortie.readUInt32LE(4)).toBe(sortie.length - 8);
  });

  it("refuse un fichier qui n'est pas un WebP", () => {
    expect(() => ajouterXmpWebp(Buffer.from("pas une image"), xmp)).toThrow(/WebP/);
  });
});
